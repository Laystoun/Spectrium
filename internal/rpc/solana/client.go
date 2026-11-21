package solana

import (
	"context"
	"net/http"
	"time"

	"spectrium/internal/rpc"
)

type Client struct {
	url        string
	httpClient *http.Client
}

func NewClient(url string) *Client {
	return &Client{
		url:        url,
		httpClient: &http.Client{Timeout: time.Second * 10},
	}
}

func (c *Client) GetSignaturesForAddress(ctx context.Context, address string, limit int) ([]SignatureInfo, error) {
	params := []any{
		address,
		map[string]any{
			"limit": limit,
		},
	}

	var sigsResult []SignatureInfo

	err := rpc.SendRPCRequest(
		ctx,
		"1",
		"getSignaturesForAddress",
		c.httpClient,
		params,
		c.url,
		&sigsResult,
	)

	if err != nil {
		return nil, err
	}

	return sigsResult, nil
}
