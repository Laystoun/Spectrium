package rpc

/*SOLANA API BLOCK*/

import (
	"bytes"
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"strings"
)

type Request struct {
	JSONRPC string `json:"jsonrpc"`
	ID      string `json:"id"`
	Method  string `json:"method"`
	Params  []any  `json:"params"`
}

type Response struct {
	Result json.RawMessage `json:"result"`
	Error  *RPCError       `json:"error"`
}

type RPCError struct {
	Code    int    `json:"code"`
	Message string `json:"message"`
}

func SendRPCRequest(
	ctx context.Context,
	id, method string,
	httpClient *http.Client,
	params []any,
	url string,
	out any,
) error {
	request := Request{
		JSONRPC: "2.0",
		ID:      id,
		Method:  method,
		Params:  params,
	}

	byteRequest, err := Encode(request)
	if err != nil {
		return err
	}

	httpRequest, err := http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		url,
		bytes.NewReader(byteRequest),
	)

	if err != nil {
		return err
	}

	httpRequest.Header.Set("Content-Type", "application/json")

	response, err := httpClient.Do(httpRequest)
	if err != nil {
		return err
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		body, _ := io.ReadAll(response.Body)
		return httpError(response.StatusCode, body)
	}

	bodyBytes, err := io.ReadAll(response.Body)
	if err != nil {
		return err
	}

	var envelope Response
	err = json.Unmarshal(bodyBytes, &envelope)
	if err != nil {
		return err
	}

	if envelope.Error != nil {
		return fmt.Errorf("RPC %d: %s", envelope.Error.Code, envelope.Error.Message)
	}

	err = json.Unmarshal(envelope.Result, out)

	if err != nil {
		return err
	}

	return nil
}

func httpError(status int, body []byte) error {
	hint := ""
	switch status {
	case http.StatusUnauthorized:
		hint = "ключ не принят"
	case http.StatusForbidden:
		hint = "ключ неверный или IP/провайдер заблокирован"
	case http.StatusTooManyRequests:
		hint = "превышен лимит запросов или кредитов"
	default:
		if status >= 500 {
			hint = "ошибка на стороне провайдера, попробуйте позже"
		}
	}

	text := strings.TrimSpace(string(body))
	if len(text) > 300 {
		text = text[:300] + "..."
	}

	if hint != "" {
		return fmt.Errorf("HTTP %d: %s; тело: %s", status, hint, text)
	}
	return fmt.Errorf("HTTP %d: %s", status, text)
}

func Encode(msg any) ([]byte, error) {
	return json.Marshal(msg)
}
