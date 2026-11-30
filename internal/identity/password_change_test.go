package identity_test

import (
	"errors"
	"net/http"
	"strings"
	"testing"

	"github.com/andrelopes-code/equori/internal/apitest"
	"github.com/andrelopes-code/equori/internal/identity"
)

const newPassword = "a new password of mine"

// TestChangePassword covers S273 and HA62.
func TestChangePassword(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)

	r := changePassword(h, h.Client, apitest.Password, newPassword)
	if r.Status != http.StatusNoContent {
		t.Fatalf("change = %d: %s", r.Status, r.Body)
	}

	h.ExpectProblem(
		signIn(h, "owner@example.com", apitest.Password),
		http.StatusUnauthorized,
		"invalid_credentials",
		"",
	)

	if r := signIn(h, "owner@example.com", newPassword); r.Status != http.StatusNoContent {
		t.Fatalf("login with the new password = %d: %s", r.Status, r.Body)
	}

	logs := h.Logs()
	if !strings.Contains(logs, "password changed") || !strings.Contains(logs, "via=api") {
		t.Fatalf("logs hold no password change line with via=api:\n%s", logs)
	}

	if strings.Contains(logs, newPassword) || strings.Contains(logs, apitest.Password) {
		t.Fatalf("logs hold a password:\n%s", logs)
	}
}

// TestChangePasswordEndsOtherSessions covers S274.
func TestChangePasswordEndsOtherSessions(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)
	other := h.SignIn("owner@example.com")

	if r := changePassword(
		h,
		h.Client,
		apitest.Password,
		newPassword,
	); r.Status != http.StatusNoContent {
		t.Fatalf("change = %d: %s", r.Status, r.Body)
	}

	if r := h.Call(other, http.MethodGet, "/api/v1/me", nil); r.Status != http.StatusUnauthorized {
		t.Fatalf("GET /me of the other session = %d, want 401: %s", r.Status, r.Body)
	}

	if r := h.Call(h.Client, http.MethodGet, "/api/v1/me", nil); r.Status != http.StatusOK {
		t.Fatalf("GET /me of the caller = %d, want 200: %s", r.Status, r.Body)
	}
}

// TestChangePasswordWrongCurrent covers S275.
func TestChangePasswordWrongCurrent(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)
	before := passwordHash(t, h, "owner@example.com")

	for i := range 5 {
		r := changePassword(h, h.Client, "not the password", newPassword)
		if r.Status != http.StatusForbidden {
			t.Fatalf("attempt %d = %d, want 403: %s", i+1, r.Status, r.Body)
		}

		h.ExpectProblem(r, http.StatusForbidden, "password_invalid", "")
	}

	h.ExpectProblem(
		changePassword(h, h.Client, "not the password", newPassword),
		http.StatusTooManyRequests,
		"too_many_attempts",
		"",
	)

	if after := passwordHash(t, h, "owner@example.com"); after != before {
		t.Fatal("the stored hash changed after a wrong current password")
	}
}

// TestChangePasswordInvalidNew covers S276.
func TestChangePasswordInvalidNew(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)
	before := passwordHash(t, h, "owner@example.com")

	for _, tc := range []struct {
		name string
		next string
	}{
		{"11 runes", "elevenrunes"},
		{"257 runes", strings.Repeat("a", 257)},
		{"equal to the current one", apitest.Password},
	} {
		h.ExpectProblem(
			changePassword(h, h.Client, apitest.Password, tc.next),
			http.StatusUnprocessableEntity,
			"validation_failed",
			"new_password",
		)
	}

	if after := passwordHash(t, h, "owner@example.com"); after != before {
		t.Fatal("the stored hash changed after an invalid new password")
	}
}

// TestChangePasswordValidatesBeforeCheck covers HA58: a rejected new_password counts no attempt.
func TestChangePasswordValidatesBeforeCheck(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)

	for range 6 {
		h.ExpectProblem(
			changePassword(h, h.Client, "not the password", "short"),
			http.StatusUnprocessableEntity,
			"validation_failed",
			"new_password",
		)
	}

	if r := changePassword(
		h,
		h.Client,
		apitest.Password,
		newPassword,
	); r.Status != http.StatusNoContent {
		t.Fatalf("change = %d, want 204: %s", r.Status, r.Body)
	}
}

// TestChangePasswordAsReader covers B2 of the spec: the role read changes the own password.
func TestChangePasswordAsReader(t *testing.T) {
	t.Parallel()

	h := apitest.New(t)
	reader := h.JoinAs("reader@example.com", h.BooksIDOf("owner@example.com"), "read")

	if r := changePassword(
		h,
		reader,
		apitest.Password,
		newPassword,
	); r.Status != http.StatusNoContent {
		t.Fatalf("change = %d: %s", r.Status, r.Body)
	}

	if r := signIn(h, "reader@example.com", newPassword); r.Status != http.StatusNoContent {
		t.Fatalf("login with the new password = %d: %s", r.Status, r.Body)
	}

	anonymous := newJarClient(t)
	if r := changePassword(
		h,
		anonymous,
		apitest.Password,
		newPassword,
	); r.Status != http.StatusUnauthorized {
		t.Fatalf("change without a session = %d, want 401: %s", r.Status, r.Body)
	}
}

// TestChangePasswordKeepsFactorAndTokens covers HA59: the second factor, its recovery codes and the
// access tokens stay.
func TestChangePasswordKeepsFactorAndTokens(t *testing.T) {
	t.Parallel()

	h, _ := loginHarness(t)
	enableTOTP(t, h)
	createToken(t, h, h.Client, "read")

	counts := memberRows(t, h, "owner@example.com")

	if r := changePassword(
		h,
		h.Client,
		apitest.Password,
		newPassword,
	); r.Status != http.StatusNoContent {
		t.Fatalf("change = %d: %s", r.Status, r.Body)
	}

	after := memberRows(t, h, "owner@example.com")
	for table, n := range counts {
		if after[table] != n {
			t.Errorf("%s rows = %d, want %d", table, after[table], n)
		}
	}

	if len(listTokens(t, h, h.Client)) != 1 {
		t.Fatal("the access token is not listed after the change")
	}
}

// TestSetPassword covers S277 and HA61.
func TestSetPassword(t *testing.T) {
	t.Parallel()

	h, _ := loginHarness(t)
	enableTOTP(t, h)

	_, pending := passwordLogin(t, h, "owner@example.com")
	if pending.Status != http.StatusAccepted {
		t.Fatalf("password = %d: %s", pending.Status, pending.Body)
	}

	id, err := h.App.Identity.SetPassword(t.Context(), "OWNER@example.com", newPassword)
	if err != nil {
		t.Fatal(err)
	}

	if id != h.MemberIDOf("owner@example.com") {
		t.Fatalf("member ID = %d, want %d", id, h.MemberIDOf("owner@example.com"))
	}

	rows := memberRows(t, h, "owner@example.com")
	if rows["identity_session"] != 0 || rows["identity_login_challenge"] != 0 {
		t.Fatalf("sessions and pending logins = %+v, want none", rows)
	}

	if rows["identity_totp"] != 1 {
		t.Fatalf("totp rows = %d, want 1", rows["identity_totp"])
	}

	if r := signIn(h, "owner@example.com", newPassword); r.Status != http.StatusAccepted {
		t.Fatalf("login with the new password = %d, want 202: %s", r.Status, r.Body)
	}

	_, err = h.App.Identity.SetPassword(t.Context(), "nobody@example.com", newPassword)
	if !errors.Is(err, identity.ErrUnknownEmail) {
		t.Fatalf("err = %v, want ErrUnknownEmail", err)
	}

	_, err = h.App.Identity.SetPassword(t.Context(), "owner@example.com", "short")
	if err == nil {
		t.Fatal("a password of 5 characters was accepted")
	}
}

func changePassword(h *apitest.Harness, c *http.Client, current, next string) apitest.Response {
	h.T().Helper()

	return h.Call(
		c,
		http.MethodPost,
		"/api/v1/me/password",
		map[string]string{"current_password": current, "new_password": next},
	)
}

// signIn posts a login with password on a client with a new cookie jar.
func signIn(h *apitest.Harness, email, password string) apitest.Response {
	h.T().Helper()

	c := &http.Client{}

	return h.Call(
		c,
		http.MethodPost,
		"/api/v1/session",
		map[string]string{"email": email, "password": password},
	)
}

func passwordHash(t *testing.T, h *apitest.Harness, email string) string {
	t.Helper()

	var hash string
	if err := h.Pool.QueryRow(
		t.Context(),
		`SELECT password_hash FROM identity_member WHERE email = $1`,
		email,
	).Scan(&hash); err != nil {
		t.Fatal(err)
	}

	return hash
}

// memberRows counts the rows of each credential table of the member with email.
func memberRows(t *testing.T, h *apitest.Harness, email string) map[string]int {
	t.Helper()

	counts := map[string]int{}

	for _, table := range []string{
		"identity_totp", "identity_recovery_code", "identity_access_token",
		"identity_login_challenge", "identity_session",
	} {
		var n int

		if err := h.Pool.QueryRow(
			t.Context(),
			`SELECT count(*) FROM `+table+` WHERE member_id = $1`,
			h.MemberIDOf(email),
		).Scan(&n); err != nil {
			t.Fatal(err)
		}

		counts[table] = n
	}

	return counts
}
