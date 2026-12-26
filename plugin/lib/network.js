import { networkInterfaces } from 'node:os'

const VIRTUAL = /(vethernet|wsl|hyper-v|virtualbox|vmware|docker|tailscale|zerotier|loopback|utun|tun\d|tap\d)/i

export function lanAddresses() {
  const preferred = []
  const fallback = []
  for (const [name, addresses] of Object.entries(networkInterfaces())) {
    for (const address of addresses || []) {
      if (address.family !== 'IPv4' || address.internal) continue
      const item = { name, address: address.address }
      if (VIRTUAL.test(name)) continue
      if (/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(address.address)) preferred.push(item)
      else fallback.push(item)
    }
  }
  return [...preferred, ...fallback]
}

export function primaryLanAddress() {
  return lanAddresses()[0]?.address ?? '127.0.0.1'
}
