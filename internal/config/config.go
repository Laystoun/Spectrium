package config

import (
	"errors"
	"fmt"
	"os"

	"github.com/joho/godotenv"
)

type Config struct {
	HeliusAPIKey string
}

func Load() (Config, error) {
	if err := godotenv.Load(); err != nil && !errors.Is(err, os.ErrNotExist) {
		return Config{}, fmt.Errorf("чтение .env: %w", err)
	}

	key := os.Getenv("HELIUS_API_KEY")
	if key == "" {
		return Config{}, errors.New("HELIUS_API_KEY не задан ни в .env, ни в окружении")
	}
	return Config{HeliusAPIKey: key}, nil
}
