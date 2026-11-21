package main

import (
	"spectrium/internal/helius"
	"spectrium/internal/rpc/solana"

	"context"
)

// App struct
type App struct {
	ctx context.Context
}

// NewApp creates a new App application struct
func NewApp() *App {
	return &App{}
}

func (a *App) GetTransfers(address string) ([]solana.Transfer, error) {
	url, err := helius.GetHeliusApiUrl()
	if err != nil {
		return nil, err
	}
	client := solana.NewClient(url)

	sigs, err := client.GetSignaturesForAddress(a.ctx, address, 20)
	if err != nil {
		return nil, err
	}

	all := []solana.Transfer{}
	for _, s := range sigs {
		tx, err := client.GetTransaction(a.ctx, s.Signature)
		if err != nil {
			return nil, err
		}
		transfers, err := solana.ExtractTransfers(tx)
		if err != nil {
			return nil, err
		}
		for _, tr := range transfers {
			if tr.From == address || tr.To == address {
				all = append(all, tr)
			}
		}
	}
	return all, nil
}

// startup is called when the app starts. The context is saved
// so we can call the runtime methods
func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}
