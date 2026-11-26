package main

import (
	"context"
	"log"
	"sync"
	"time"

	"spectrium/internal/helius"
	"spectrium/internal/rpc/solana"
)

type App struct {
	ctx context.Context
}

type TransferView struct {
	From     string `json:"from"`
	To       string `json:"to"`
	Amount   uint64 `json:"amount"`
	Mint     string `json:"mint"`
	Decimals int    `json:"decimals"`
	Symbol   string `json:"symbol"`
}

type TxView struct {
	Signature string         `json:"signature"`
	Blocktime int64          `json:"blockTime"`
	Fee       uint64         `json:"fee"`
	Delta     int64          `json:"delta"`
	Failed    bool           `json:"failed"`
	Transfers []TransferView `json:"transfers"`
}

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

func fetchTx(ctx context.Context, c *solana.Client, sig string) (*solana.Transaction, error) {
	var err error
	for attempt := 0; attempt < 3; attempt++ {
		var tx *solana.Transaction
		tx, err = c.GetTransaction(ctx, sig)
		if err == nil {
			return tx, nil
		}
		select {
		case <-ctx.Done():
			return nil, ctx.Err()
		case <-time.After(time.Duration(attempt+1) * 400 * time.Millisecond):
		}
	}
	return nil, err
}

func buildTxView(s solana.SignatureInfo, tx *solana.Transaction, address string) TxView {
	transfers, err := solana.ExtractTransfers(tx)
	if err != nil {
		log.Printf("ExtractTransfers %s: %v", s.Signature, err)
	}

	views := make([]TransferView, 0, len(transfers))
	for _, t := range transfers {
		views = append(views, TransferView{
			From:     t.From,
			To:       t.To,
			Amount:   t.Amount,
			Mint:     t.Mint,
			Decimals: t.Decimals,
			Symbol:   solana.TokenSymbol(t.Mint),
		})
	}

	var blockTime int64
	if s.BlockTime != nil {
		blockTime = *s.BlockTime
	}

	return TxView{
		Signature: s.Signature,
		Blocktime: blockTime,
		Fee:       tx.Meta.Fee,
		Delta:     solana.WalletDelta(tx, address),
		Failed:    tx.Meta.Err != nil,
		Transfers: views,
	}
}

func (a *App) GetWalletTransactions(address string, limit int) ([]TxView, error) {
	return a.loadWalletTransactions(address, limit, 0)
}


func (a *App) GetWalletTransactionsSince(address string, limit int, since int64) ([]TxView, error) {
	return a.loadWalletTransactions(address, limit, since)
}

func (a *App) loadWalletTransactions(address string, limit int, since int64) ([]TxView, error) {
	url, err := helius.GetHeliusApiUrl()
	if err != nil {
		return nil, err
	}
	client := solana.NewClient(url)

	sigs, err := client.GetSignaturesForAddress(a.ctx, address, limit)
	if err != nil {
		return nil, err
	}

	if since > 0 {
		recent := make([]solana.SignatureInfo, 0, len(sigs))
		for _, s := range sigs {
			if s.BlockTime != nil && *s.BlockTime >= since {
				recent = append(recent, s)
			}
		}
		sigs = recent
	}

	results := make([]*TxView, len(sigs))
	errs := make([]error, len(sigs))
	sem := make(chan struct{}, 4)
	var wg sync.WaitGroup

	for i, s := range sigs {
		wg.Add(1)
		go func(i int, s solana.SignatureInfo) {
			defer wg.Done()
			sem <- struct{}{}
			defer func() { <-sem }()

			tx, err := fetchTx(a.ctx, client, s.Signature)
			if err != nil {
				errs[i] = err
				return
			}
			v := buildTxView(s, tx, address)
			results[i] = &v
		}(i, s)
	}
	wg.Wait()

	res := make([]TxView, 0, len(sigs))
	var lastErr error
	for i := range sigs {
		if results[i] != nil {
			res = append(res, *results[i])
		} else if errs[i] != nil {
			log.Printf("getTransaction %s: %v", sigs[i].Signature, errs[i])
			lastErr = errs[i]
		}
	}
	if len(res) == 0 && lastErr != nil {
		return nil, lastErr
	}
	return res, nil
}

func (a *App) startup(ctx context.Context) {
	a.ctx = ctx
}