package app

import "encoding/json/jsontext"

// addScheduleBrokerage moves a version 41 archive to version 42, which adds brokerage_id to
// planning_schedule (migration 00168, A278 SB8). An earlier schedule funds no brokerage.
func addScheduleBrokerage(tables []ArchiveTable) ([]ArchiveTable, error) {
	return withField(tables, "planning_schedule", "brokerage_id", jsontext.Value("null"))
}
