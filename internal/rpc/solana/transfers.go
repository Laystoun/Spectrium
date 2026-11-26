package solana

import (
	"encoding/json"
)

const SystemProgramID = "11111111111111111111111111111111"

type Transfer struct {
	From      string
	To        string
	Amount    uint64
	ProgramID string
	Kind      string
}

type TokenDelta struct {
	Mint   string  `json:"mint"`
	Amount float64 `json:"amount"`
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
		ProgramID: ins.ProgramID,
		Kind:      parsed.Type,
	}, true, nil
}

func ExtractTransfers(tx *Transaction) ([]Transfer, error) {
	if tx.Meta.Err != nil {
		return nil, nil
	}

	var transfers []Transfer

	for _, ins := range tx.Transaction.Message.Instructions {
		tr, ok, err := parseSystemTransfer(ins)
		if err != nil {
			return nil, err
		}
		if ok {
			transfers = append(transfers, tr)
		}
	}

	for _, inner := range tx.Meta.InnerInstructions {
		for _, ins := range inner.Instructions {
			tr, ok, err := parseSystemTransfer(ins)
			if err != nil {
				return nil, err
			}
			if ok {
				transfers = append(transfers, tr)
			}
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