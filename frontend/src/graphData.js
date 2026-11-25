const LAMPORTS = 1_000_000_000

export const formatSol = (lamports) => String(Number((lamports / LAMPORTS).toFixed(6)))

export const shortAddress = (address) =>
    address.length > 12 ? `${address.slice(0, 4)}....${address.slice(-4)}` : address

export function buildGraphData(address, transactions) {
    const nodes = [{ id: address, type: "wallet", val: 6, label: shortAddress(address) }]
    const links = []

    for (const tx of transactions) {
        const transfers = (tx.transfers ?? []).filter(t => (t.from === address) !== (t.to === address))

        let incoming = 0
        let outgoing = 0
        for (const t of transfers) {
            if (t.to === address) incoming += t.amount
            else outgoing += t.amount
        }

        const delta = tx.delta ?? incoming - outgoing
        const direction = delta < 0 ? "out" : delta > 0 ? "in" : "none"
        const sign = delta > 0 ? "+" : delta < 0 ? "-" : ""
        const tokens = tx.tokens ?? []

        nodes.push({
            id: tx.signature,
            type: "tx",
            val: 2,
            direction,
            incoming,
            outgoing,
            delta,
            fee: tx.fee ?? 0,
            failed: !!tx.failed,
            blockTime: tx.blockTime,
            transfers,
            tokens,
            label: delta === 0
                ? (tokens.length > 0 ? "tokens" : "0")
                : sign + formatSol(Math.abs(delta))
        })

        links.push(
            direction === "in"
                ? { source: tx.signature, target: address, direction }
                : { source: address, target: tx.signature, direction }
        )
    }

    return { nodes, links }
}