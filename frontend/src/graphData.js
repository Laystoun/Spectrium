import { getHub } from './hubs.js'

const LAMPORTS = 1_000_000_000

export const formatSol = (lamports) => String(Number((lamports / LAMPORTS).toFixed(6)))

export const shortAddress = (address) =>
    address.length > 12 ? `${address.slice(0, 4)}....${address.slice(-4)}` : address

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

// Добавляет в граф транзакции кошелька `owner`.
// Ничего не мутирует в `data`: возвращает только НОВЫЕ узлы и связи.
//  - onlyOutgoing: оставить только переводы ОТ owner (для прослеживания «куда ушло дальше»)
//  - anchor: узел, рядом с которым появятся новые узлы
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

        let incoming = 0
        let outgoing = 0
        for (const t of transfers) {
            if (t.to === owner) incoming += t.amount
            else outgoing += t.amount
        }

        const net = incoming - outgoing
        const direction = net > 0 ? "in" : net < 0 ? "out" : "none"
        const sign = net > 0 ? "+" : net < 0 ? "-" : ""

        addNode({
            id: tx.signature,
            type: "tx",
            val: 2,
            owner,
            direction,
            incoming,
            outgoing,
            net,
            fee: tx.fee ?? 0,
            failed: !!tx.failed,
            blockTime: tx.blockTime,
            transfers,
            label: sign + formatSol(Math.abs(net))
        })

        links.push(
            direction === "in"
                ? { source: tx.signature, target: owner, direction }
                : { source: owner, target: tx.signature, direction }
        )

        // Хабы (биржи/DEX) сразу рисуем узлами; обычные адреса — только по кнопке Trace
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

// Прослеживание: получатель `address` из транзакции `txNode`.
// `transactions` — его транзакции, начиная со времени txNode (их грузит бэкенд).
// Возвращает НОВЫЙ объект данных; существующие узлы остаются теми же объектами,
// поэтому их позиции в графе сохраняются.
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