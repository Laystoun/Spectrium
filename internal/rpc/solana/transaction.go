package solana

import (
	"spectrium/internal/rpc"
	"context"
	"encoding/json"
	"fmt"
)

type Transaction struct {
	Meta        Meta            `json:"meta"`
	Transaction TransactionBody `json:"transaction"`
}

type Meta struct {
	PreBalances       []uint64           `json:"preBalances"`
	PostBalances      []uint64           `json:"postBalances"`
	Fee               uint64             `json:"fee"`
	Err               *json.RawMessage   `json:"err"`
	InnerInstructions []InnerInstruction `json:"innerInstructions"`
	PreTokenBalances  []TokenBalance     `json:"preTokenBalances"`
	PostTokenBalances []TokenBalance     `json:"postTokenBalances"`
}

type TokenBalance struct {
	AccountIndex  int           `json:"accountIndex"`
	Mint          string        `json:"mint"`
	Owner         string        `json:"owner"`
	UITokenAmount UITokenAmount `json:"uiTokenAmount"`
}

type UITokenAmount struct {
	Amount   string `json:"amount"`
	Decimals int    `json:"decimals"`
}

type TransactionBody struct {
	Message Message `json:"message"`
}

type Message struct {
	AccountKeys  []AccountKey  `json:"accountKeys"`
	Instructions []Instruction `json:"instructions"`
}

type AccountKey struct {
	PubKey   string `json:"pubkey"`
	Signer   bool   `json:"signer"`
	Writable bool   `json:"writable"`
}

type Instruction struct {
	Program   string          `json:"program"`
	ProgramID string          `json:"programId"`
	Parsed    json.RawMessage `json:"parsed"`
}

type InnerInstruction struct {
	Index        int           `json:"index"`
	Instructions []Instruction `json:"instructions"`
}

type ParsedInstruction struct {
	Type string          `json:"type"`
	Info json.RawMessage `json:"info"`
}

type SystemTransferInfo struct {
	Source      string `json:"source"`
	Destination string `json:"destination"`
	Lamports    uint64 `json:"lamports"`
}

func (c *Client) GetTransaction(ctx context.Context, signature string) (*Transaction, error) {
	params := []any{
		signature,
		map[string]any{
			"encoding":                       "jsonParsed",
			"maxSupportedTransactionVersion": 1,
		},
	}

	var tx *Transaction
	err := rpc.SendRPCRequest(
		ctx,
		"1", "getTransaction",
		c.httpClient, params,
		c.url, &tx,
	)

	if err != nil {
		return nil, err
	}

	if tx == nil {
		return nil, fmt.Errorf("Transaction not found")
	}

	return tx, nil
}
