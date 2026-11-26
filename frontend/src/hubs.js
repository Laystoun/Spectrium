// Известные «хабы»: биржи и DEX/лаунчпады. Хаб в графе — конечная точка трассировки:
// после него монеты смешиваются с чужими, и идти дальше по ним бессмысленно.
//
// ВАЖНО: адреса взяты из открытых источников, перед релизом их стоит сверить
// (Solscan / SolanaFM показывают метки "Binance", "OKX" и т.д.).
//
// kind: "exchange" | "dex" | "launchpad"
const HUBS = {
    solana: {
        // Биржи (горячие кошельки; у каждой биржи их десятки, список надо пополнять)
        "5tzFkiKscXHK5ZXCGbXZxdw7gTjjD1mBwuoFbhUvuAi9": { name: "Binance", kind: "exchange" },
        "9WzDXwBbmkg8ZTbNMqUxvQRAyrZzDsGYdLVL9zYtAWWM": { name: "Binance", kind: "exchange" },
        "2ojv9BAiHUrvsm9gxDe7fJSzbNZSJcxZvf8dqmWGHG8S": { name: "Binance", kind: "exchange"},
        "3gd3dqgtJ4jWfBfLYTX67DALFetjc5iS72sCgRhCkW2u": { name: "Binance", kind: "exchange"},
        "6QJzieMYfp7yr3EdrePaQoG3Ghxs2wM98xSLRu8Xh56U": { name: "Binance", kind: "exchange"},
        "AC5RDfQFmDS1deWZos921JfqscXdByf8BKHs5ACWjtW2": { name: "Bybit", kind: "exchange" },
        "5VCwKtCXgCJ6kit5FybXjvriW3xELsFDhYrPSqtJNmcD": { name: "OKX", kind: "exchange" },

        // Программы DEX / лаунчпадов (это адреса программ, а не кошельков:
        // в обычных SOL-переводах они почти не встречаются, пригодятся при разборе инструкций)
        "JUP6LkbZbjS1jKKwapdHNy74zcZ3tLUZoi5QNyVTaV4": { name: "Jupiter", kind: "dex" },
        "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": { name: "Raydium", kind: "dex" },
        "CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK": { name: "Raydium CLMM", kind: "dex" },
        "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": { name: "Pump.fun", kind: "launchpad" },
        "pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA": { name: "PumpSwap", kind: "dex" },
        "whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc": { name: "Orca Whirlpool", kind: "dex" },
        "LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo": { name: "Meteora DLMM", kind: "dex" }
    }
}

// Возвращает { name, kind } или null, если адрес не хаб.
export function getHub(network, address) {
    return HUBS[network]?.[address] ?? null
}