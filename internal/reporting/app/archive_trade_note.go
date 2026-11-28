package app

import "encoding/json/jsontext"

// addTradeNotes moves a version 39 archive to version 40, which adds note_id to ledger_trade
// (migration 00163, A273 NM1). An earlier archive holds no note, so the note is null.
func addTradeNotes(tables []ArchiveTable) ([]ArchiveTable, error) {
	return withField(tables, "ledger_trade", "note_id", jsontext.Value("null"))
}
