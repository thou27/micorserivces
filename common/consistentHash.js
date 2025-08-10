// common/consistentHash.js
const crypto = require('crypto');

function hashToUint32(str) {
  const digest = crypto.createHash('md5').update(str).digest();
  return digest.readUInt32BE(0);
}

class ConsistentHashRing {
  constructor({ vnodes = 100 } = {}) {
    this.vnodes = vnodes;
    this.ring = [];         // [{hash, node}]
    this.nodes = new Map(); // id -> node
  }

  addNode(node) {
    if (this.nodes.has(node.id)) return;
    this.nodes.set(node.id, node);
    for (let i = 0; i < this.vnodes; i++) {
      const h = hashToUint32(`${node.type}:${node.id}#${i}`);
      this.ring.push({ hash: h, node });
    }
    this.ring.sort((a, b) => a.hash - b.hash);
  }

  removeNode(nodeId) {
    if (!this.nodes.has(nodeId)) return;
    const type = this.nodes.get(nodeId).type;
    this.nodes.delete(nodeId);
    this.ring = this.ring.filter(e => !(e.node.id === nodeId && e.node.type === type));
  }

  clear() { this.ring = []; this.nodes.clear(); }

  getNode(key) {
    if (this.ring.length === 0) return null;
    const keyHash = hashToUint32(String(key));
    let low = 0, high = this.ring.length;
    while (low < high) {
      const mid = (low + high) >>> 1;
      if (this.ring[mid].hash < keyHash) low = mid + 1; else high = mid;
    }
    const idx = low < this.ring.length ? low : 0;
    return this.ring[idx].node;
  }
}

module.exports = { ConsistentHashRing };

