package solana

import (
	"context"

	"spectrium/internal/rpc"
)

type Balance struct {
	Value uint64 `json:"value"`
}

func (c *Client) GetBalance(ctx context.Context, address string) (uint64, error) {
	params := []any{address}

	var value Balance
	err := rpc.SendRPCRequest(
		ctx,
		"1", "getBalance",
		c.httpClient, params,
		c.url, &value,
	)
	if err != nil {
		return 0, err
	}

	return value.Value, nil
}
