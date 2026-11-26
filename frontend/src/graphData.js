import { getHub } from './hubs.js'

const SOL_DECIMALS = 9

export function formatAmount(raw, decimals) {
    const value = Number(raw) / 10 ** decimals
    return value.toLocaleString("en-US", { maximumFractionDigits: Math.min(decimals, 6) })
}

export const formatSol = (lamports) => formatAmount(lamports, SOL_DECIMALS)

export const shortAddress = (address) =>
    address.length > 12 ? `${address.slice(0, 4)}....${address.slice(-4)}` : address

export function assetLabel(transfer) {
    if (transfer.symbol) return transfer.symbol
    if (!transfer.mint) return "SOL"
    return shortAddress(transfer.mint)
}

export function signedAmount(raw, asset) {
    const sign = raw > 0 ? "+" : raw < 0 ? "-" : ""
    return sign + formatAmount(Math.abs(raw), asset.decimals) + " " + asset.label
}

export function summarizeAssets(transfers, address) {
    const byMint = new Map()

    for (const t of transfers) {
        const isIn = t.to === address
        const isOut = t.from === address
        if (isIn === isOut) continue

        const mint = t.mint ?? ""
        let asset = byMint.get(mint)
        if (!asset) {
            asset = {
                mint,
                label: assetLabel(t),
                known: !mint || !!t.symbol,
                decimals: t.decimals ?? SOL_DECIMALS,
                incoming: 0,
                outgoing: 0,
                net: 0
            }
            byMint.set(mint, asset)
        }

        if (isIn) asset.incoming += t.amount
        else asset.outgoing += t.amount
    }

    const assets = [...byMint.values()]
    for (const a of assets) a.net = a.incoming - a.outgoing
    return assets
}

function txLabel(assets) {
    const parts = assets.filter(a => a.net !== 0).map(a => signedAmount(a.net, a))
    if (parts.length === 0) return "0"
    if (parts.length <= 2) return parts.join(" / ")
    return `${parts[0]} (+${parts.length - 1} more)`
}

// force-graph после инициализации заменяет source/target в ссылках на объекты узлов
const endId = (end) => (typeof end === "object" ? end.id : end)

const jitter = () => (Math.random() - 0.5) * 40

// Новый узел появляется рядом с «родителем», а не в точке (0,0) — граф не «взрывается»
function placeNear(node, origin) {
    if (origin && origin.x != null && origin.y != null) {
        node.x = origin.x + jitter()
        node.y = origin.y + jitter()
    }
    return node
}

function hubNode(address, hub) {
    return { id: address, type: "hub", val: 5, label: hub.name, hub }
}

export function expandGraph(network, data, owner, transactions, { onlyOutgoing = false, anchor = null } = {}) {
    const ids = new Set(data.nodes.map(node => node.id))
    const nodes = []
    const links = []

    const addNode = (node) => {
        if (ids.has(node.id)) return
        ids.add(node.id)
        nodes.push(placeNear(node, anchor))
    }

    for (const tx of transactions) {
        if (ids.has(tx.signature)) continue

        let transfers = (tx.transfers ?? []).filter(t => (t.from === owner) !== (t.to === owner))
        if (onlyOutgoing) transfers = transfers.filter(t => t.from === owner)
        if (transfers.length === 0) continue

        const assets = summarizeAssets(transfers, owner)
        const hasIn = assets.some(a => a.net > 0)
        const hasOut = assets.some(a => a.net < 0)
        const direction = hasIn && hasOut ? "mixed" : hasIn ? "in" : hasOut ? "out" : "none"

        addNode({
            id: tx.signature,
            type: "tx",
            val: 2,
            owner,
            direction,
            assets,
            fee: tx.fee ?? 0,
            failed: !!tx.failed,
            blockTime: tx.blockTime,
            transfers,
            label: txLabel(assets)
        })

        links.push(
            direction === "in"
                ? { source: tx.signature, target: owner, direction }
                : { source: owner, target: tx.signature, direction }
        )

        for (const t of transfers) {
            const incomingTransfer = t.to === owner
            const peer = incomingTransfer ? t.from : t.to
            const hub = getHub(network, peer)
            if (!hub) continue

            addNode(hubNode(peer, hub))

            const link = incomingTransfer
                ? { source: peer, target: tx.signature, direction: "in" }
                : { source: tx.signature, target: peer, direction: "out" }
            const duplicate = links.some(l => l.source === link.source && l.target === link.target)
            if (!duplicate) links.push(link)
        }
    }

    return { nodes, links }
}

export function buildGraphData(network, address, transactions) {
    const wallet = { id: address, type: "wallet", val: 6, label: shortAddress(address) }
    const base = { nodes: [wallet], links: [] }
    const extra = expandGraph(network, base, address, transactions, { anchor: null })
    return { nodes: [wallet, ...extra.nodes], links: extra.links }
}

export function traceWallet(network, data, txNode, address, transactions) {
    const nodes = [...data.nodes]
    const links = [...data.links]
    const since = txNode.blockTime ?? 0

    let wallet = nodes.find(node => node.id === address)
    if (!wallet) {
        wallet = placeNear(
            { id: address, type: "wallet", val: 4, label: shortAddress(address) },
            txNode
        )
        nodes.push(wallet)
    }
    wallet.traced = true
    wallet.since = wallet.since == null ? since : Math.min(wallet.since, since)

    const linked = links.some(l => endId(l.source) === txNode.id && endId(l.target) === address)
    if (!linked) links.push({ source: txNode.id, target: address, direction: "out" })

    const extra = expandGraph(network, { nodes, links }, address, transactions, {
        onlyOutgoing: true,
        anchor: wallet
    })
    wallet.traceCount = (wallet.traceCount ?? 0) + extra.nodes.filter(node => node.type === "tx").length

    return { nodes: [...nodes, ...extra.nodes], links: [...links, ...extra.links] }
}