package helius

import "spectrium/internal/config"

const HELIUS_API_URL = "https://mainnet.helius-rpc.com/"

func GetHeliusApiUrl() (string, error) {
	apiKey, err := config.Load()
	if err != nil {
		return "", err
	}
	return HELIUS_API_URL + "?api-key=" + apiKey.HeliusAPIKey, nil
}
