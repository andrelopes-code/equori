package httpapi

import (
	"encoding/json"

	"github.com/google/uuid"
)

// brokerageChange is the brokerage_id of updateScheduleMatching: set tells an absent field, which
// keeps the stored brokerage, from null, which clears it (A278).
type brokerageChange struct {
	set   bool
	value uuid.UUID
}

func (c *brokerageChange) UnmarshalJSON(b []byte) error {
	c.set = true

	if string(b) == "null" {
		return nil
	}

	return json.Unmarshal(b, &c.value)
}

// change returns the brokerage to store, uuid.Nil to clear it, or nil to keep it.
func (c brokerageChange) change() *uuid.UUID {
	if !c.set {
		return nil
	}

	return &c.value
}
