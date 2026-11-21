package solana

import "encoding/json"

type SignatureInfo struct {
	Signature string           `json:"signature"`
	Slot      int64            `json:"slot"`
	BlockTime *int64           `json:"blockTime"`
	Memo      *string          `json:"memo"`
	Err       *json.RawMessage `json:"err"`
}
