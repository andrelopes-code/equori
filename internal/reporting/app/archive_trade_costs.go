package app

import "encoding/json/jsontext"

// addTradeCostsPending moves a version 40 archive to version 41, which adds costs_pending to
// ledger_trade (migration 00166, A274 TC1). An earlier archive holds no pending costs.
func addTradeCostsPending(tables []ArchiveTable) ([]ArchiveTable, error) {
	return withField(tables, "ledger_trade", "costs_pending", jsontext.Value("false"))
}
