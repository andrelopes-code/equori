package main

import (
	"bufio"
	"context"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"

	"golang.org/x/term"

	"github.com/andrelopes-code/equori/internal/identity"
	"github.com/andrelopes-code/equori/internal/ledger"
	"github.com/andrelopes-code/equori/internal/platform/locale"
	"github.com/andrelopes-code/equori/internal/platform/money"
)

const userUsage = `usage: equori user create --email EMAIL --language LANG --region REGION [--currency CODE] [--admin]
       equori user reset-second-factor --email EMAIL
       equori user set-password --email EMAIL

create reads the password from stdin: prompted without echo on a terminal,
otherwise the first line of input.

reset-second-factor deletes the member's TOTP, passkeys, recovery codes, pending
logins and sessions (ADR 030).

set-password reads the password as create does, then ends the member's sessions
and pending logins; the second factor and the access tokens stay.`

func userCommand(args []string) error {
	if len(args) > 0 {
		switch args[0] {
		case "create":
			return createUser(args[1:])
		case "reset-second-factor":
			return resetSecondFactor(args[1:])
		case "set-password":
			return setPassword(args[1:])
		}
	}

	fmt.Fprintln(os.Stderr, userUsage)

	return errUsage
}

// createUserArgs holds the flags of user create.
type createUserArgs struct {
	email    string
	language string
	region   string
	currency string
	admin    bool
}

func createUser(args []string) error {
	in, err := parseCreateArgs(args)
	if err != nil {
		return err
	}

	l, base, err := userSettings(in.language, in.region, in.currency)
	if err != nil {
		return err
	}

	password, err := readPassword()
	if err != nil {
		return err
	}

	cfg, log, err := setup()
	if err != nil {
		return err
	}

	ctx := context.Background()

	db, err := openDatabase(ctx, cfg, log, false)
	if err != nil {
		return err
	}
	defer db.Close(log)

	role := identity.RoleMember
	if in.admin {
		role = identity.RoleAdmin
	}

	module, err := identity.New(db.Pool, identity.Config{}, log)
	if err != nil {
		return err
	}

	user, err := module.CreateMember(ctx, in.email, password, role, l, base)
	if err != nil {
		return fmt.Errorf("create user: %w", err)
	}

	fmt.Fprintf(os.Stderr, "created %s user %s (id %d)\n", user.Role, user.Email, user.ID)

	return nil
}

// parseCreateArgs parses the flags of user create; --email, --language and --region are required
// and no positional argument is allowed.
func parseCreateArgs(args []string) (createUserArgs, error) {
	var in createUserArgs

	fs := flag.NewFlagSet("user create", flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	fs.StringVar(&in.email, "email", "", "")
	fs.StringVar(&in.language, "language", "", "")
	fs.StringVar(&in.region, "region", "", "")
	fs.StringVar(&in.currency, "currency", "", "")

	fs.BoolVar(&in.admin, "admin", false, "")

	err := fs.Parse(args)
	if err != nil || in.email == "" || in.language == "" || in.region == "" || fs.NArg() > 0 {
		fmt.Fprintln(os.Stderr, userUsage)
		return createUserArgs{}, errUsage
	}

	return in, nil
}

func resetSecondFactor(args []string) error {
	email, err := emailArgs("user reset-second-factor", args)
	if err != nil {
		fmt.Fprintln(os.Stderr, userUsage)
		return err
	}

	cfg, log, err := setup()
	if err != nil {
		return err
	}

	ctx := context.Background()

	db, err := openDatabase(ctx, cfg, log, false)
	if err != nil {
		return err
	}
	defer db.Close(log)

	module, err := identity.New(db.Pool, identity.Config{}, log)
	if err != nil {
		return err
	}

	id, err := module.ResetSecondFactor(ctx, email)
	if errors.Is(err, identity.ErrUnknownEmail) {
		return fmt.Errorf("no user has email %s", email)
	}

	if err != nil {
		return fmt.Errorf("reset second factor: %w", err)
	}

	fmt.Fprintf(os.Stderr, "reset the second factor of user %s (id %d)\n", email, id)

	return nil
}

// setPassword applies HA61: the host operator sets the password of a member who lost it.
func setPassword(args []string) error {
	email, err := emailArgs("user set-password", args)
	if err != nil {
		fmt.Fprintln(os.Stderr, userUsage)
		return err
	}

	password, err := readPassword()
	if err != nil {
		return err
	}

	cfg, log, err := setup()
	if err != nil {
		return err
	}

	ctx := context.Background()

	db, err := openDatabase(ctx, cfg, log, false)
	if err != nil {
		return err
	}
	defer db.Close(log)

	module, err := identity.New(db.Pool, identity.Config{}, log)
	if err != nil {
		return err
	}

	id, err := module.SetPassword(ctx, email, password)
	if errors.Is(err, identity.ErrUnknownEmail) {
		return fmt.Errorf("no user has email %s", email)
	}

	if err != nil {
		return fmt.Errorf("set password: %w", err)
	}

	log.InfoContext(ctx, "password changed", "member_id", id, "via", "cli")
	fmt.Fprintf(os.Stderr, "set the password of user %s (id %d); its sessions ended\n", email, id)

	return nil
}

// emailArgs parses the flags of a user subcommand that takes only --email; --email is required and
// no positional argument is allowed.
func emailArgs(command string, args []string) (string, error) {
	fs := flag.NewFlagSet(command, flag.ContinueOnError)
	fs.SetOutput(io.Discard)
	email := fs.String("email", "", "")

	if err := fs.Parse(args); err != nil || *email == "" || fs.NArg() > 0 {
		return "", errUsage
	}

	return *email, nil
}

// userSettings resolves the profile and base currency of a new user; without a currency the region default applies.
func userSettings(language, region, currency string) (locale.Locale, money.Currency, error) {
	l := locale.Locale{Language: language, Region: region}
	if !locale.ValidLanguage(language) {
		return l, "", fmt.Errorf("--language %q must be an ISO 639 language code", language)
	}

	if !locale.ValidRegion(region) {
		return l, "", fmt.Errorf("--region %q must be an ISO 3166-1 alpha-2 code", region)
	}

	if currency == "" {
		base, ok := ledger.DefaultBaseCurrency(region)
		if !ok {
			return l, "", fmt.Errorf("--currency is required for region %s", region)
		}

		return l, base, nil
	}

	base, err := money.ParseCurrency(currency)
	if err != nil {
		return l, "", fmt.Errorf("--currency: %w", err)
	}

	return l, base, nil
}

func readPassword() (string, error) {
	//nolint:gosec // file descriptors fit in int.
	fd := int(os.Stdin.Fd())
	if term.IsTerminal(fd) {
		fmt.Fprint(os.Stderr, "Password: ")

		b, err := term.ReadPassword(fd)

		fmt.Fprintln(os.Stderr)

		return string(b), err
	}

	line, err := bufio.NewReader(os.Stdin).ReadString('\n')
	if err != nil && !errors.Is(err, io.EOF) {
		return "", fmt.Errorf("read password: %w", err)
	}

	return strings.TrimRight(line, "\r\n"), nil
}
