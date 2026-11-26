package solana

import (
	"encoding/json"
	"strconv"
)

const (
	SystemProgramID    = "11111111111111111111111111111111"
	TokenProgramID     = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA"
	Token2022ProgramID = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb"
	SolDecimals        = 9
)

type Transfer struct {
	From      string
	To        string
	Amount    uint64
	Mint      string
	Decimals  int
	ProgramID string
	Kind      string
}

type TokenTransferInfo struct {
	Source      string         `json:"source"`
	Destination string         `json:"destination"`
	Authority   string         `json:"authority"`
	Mint        string         `json:"mint"`
	Amount      string         `json:"amount"`
	TokenAmount *UITokenAmount `json:"tokenAmount"`
}

type tokenAccount struct {
	Owner    string
	Mint     string
	Decimals int
}

func tokenAccounts(tx *Transaction) map[string]tokenAccount {
	keys := tx.Transaction.Message.AccountKeys
	res := make(map[string]tokenAccount)

	add := func(list []TokenBalance) {
		for _, b := range list {
			if b.AccountIndex < 0 || b.AccountIndex >= len(keys) {
				continue
			}
			res[keys[b.AccountIndex].PubKey] = tokenAccount{
				Owner:    b.Owner,
				Mint:     b.Mint,
				Decimals: b.UITokenAmount.Decimals,
			}
		}
	}
	add(tx.Meta.PreTokenBalances)
	add(tx.Meta.PostTokenBalances)
	return res
}

func parseSystemTransfer(ins Instruction) (Transfer, bool, error) {
	if ins.ProgramID != SystemProgramID || len(ins.Parsed) == 0 {
		return Transfer{}, false, nil
	}

	var parsed ParsedInstruction
	if err := json.Unmarshal(ins.Parsed, &parsed); err != nil {
		return Transfer{}, false, err
	}
	if parsed.Type != "transfer" {
		return Transfer{}, false, nil
	}

	var info SystemTransferInfo
	if err := json.Unmarshal(parsed.Info, &info); err != nil {
		return Transfer{}, false, err
	}

	return Transfer{
		From:      info.Source,
		To:        info.Destination,
		Amount:    info.Lamports,
		Mint:      "",
		Decimals:  SolDecimals,
		ProgramID: ins.ProgramID,
		Kind:      parsed.Type,
	}, true, nil
}

func parseTokenTransfer(ins Instruction, accounts map[string]tokenAccount) (Transfer, bool, error) {
	isToken := ins.ProgramID == TokenProgramID || ins.ProgramID == Token2022ProgramID
	if !isToken || len(ins.Parsed) == 0 {
		return Transfer{}, false, nil
	}

	var parsed ParsedInstruction
	if err := json.Unmarshal(ins.Parsed, &parsed); err != nil {
		return Transfer{}, false, err
	}
	if parsed.Type != "transfer" && parsed.Type != "transferChecked" {
		return Transfer{}, false, nil
	}

	var info TokenTransferInfo
	if err := json.Unmarshal(parsed.Info, &info); err != nil {
		return Transfer{}, false, err
	}

	src, srcOk := accounts[info.Source]
	dst, dstOk := accounts[info.Destination]

	rawAmount := info.Amount
	decimals := 0
	switch {
	case info.TokenAmount != nil:
		rawAmount = info.TokenAmount.Amount
		decimals = info.TokenAmount.Decimals
	case srcOk:
		decimals = src.Decimals
	case dstOk:
		decimals = dst.Decimals
	}

	amount, err := strconv.ParseUint(rawAmount, 10, 64)
	if err != nil {
		return Transfer{}, false, err
	}

	mint := info.Mint
	if mint == "" && srcOk {
		mint = src.Mint
	}
	if mint == "" && dstOk {
		mint = dst.Mint
	}

	from := info.Authority
	if srcOk && src.Owner != "" {
		from = src.Owner
	}
	to := info.Destination
	if dstOk && dst.Owner != "" {
		to = dst.Owner
	}

	return Transfer{
		From:      from,
		To:        to,
		Amount:    amount,
		Mint:      mint,
		Decimals:  decimals,
		ProgramID: ins.ProgramID,
		Kind:      parsed.Type,
	}, true, nil
}

func parseInstruction(ins Instruction, accounts map[string]tokenAccount) (Transfer, bool, error) {
	tr, ok, err := parseSystemTransfer(ins)
	if err != nil || ok {
		return tr, ok, err
	}
	return parseTokenTransfer(ins, accounts)
}

func ExtractTransfers(tx *Transaction) ([]Transfer, error) {
	if tx.Meta.Err != nil {
		return nil, nil
	}

	accounts := tokenAccounts(tx)
	var transfers []Transfer

	collect := func(list []Instruction) error {
		for _, ins := range list {
			tr, ok, err := parseInstruction(ins, accounts)
			if err != nil {
				return err
			}
			if ok {
				transfers = append(transfers, tr)
			}
		}
		return nil
	}

	if err := collect(tx.Transaction.Message.Instructions); err != nil {
		return nil, err
	}
	for _, inner := range tx.Meta.InnerInstructions {
		if err := collect(inner.Instructions); err != nil {
			return nil, err
		}
	}

	return transfers, nil
}

func WalletDelta(tx *Transaction, address string) int64 {
	for i, k := range tx.Transaction.Message.AccountKeys {
		if k.PubKey == address &&
			i < len(tx.Meta.PreBalances) && i < len(tx.Meta.PostBalances) {
			return int64(tx.Meta.PostBalances[i]) - int64(tx.Meta.PreBalances[i])
		}
	}
	return 0
}