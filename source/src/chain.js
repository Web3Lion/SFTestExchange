// Real network layer: HashPack (WalletConnect) signs, Hedera testnet records, the public mirror node reads back.
import { DAppConnector } from '../node_modules/@hashgraph/hedera-wallet-connect/dist/lib/dapp/index.js';
import { HederaSessionEvent, HederaJsonRpcMethod, HederaChainId } from '../node_modules/@hashgraph/hedera-wallet-connect/dist/lib/shared/index.js';
import {
  LedgerId, AccountId, TokenId, NftId, ContractId, FileId, PublicKey, Hbar,
  ContractExecuteTransaction, ContractCreateTransaction, FileCreateTransaction, FileAppendTransaction,
  TokenAssociateTransaction, AccountAllowanceApproveTransaction, AccountAllowanceDeleteTransaction,
  TokenCreateTransaction, TokenMintTransaction, TokenType, TokenSupplyType,
} from '@hiero-ledger/sdk';
import { Interface } from 'ethers';
import contract from './contract.json';

const MIRROR = 'https://testnet.mirrornode.hedera.com';
const iface = new Interface(contract.abi);
const CHUNK = 4500;
const HEX = contract.bytecode;
const sleep = ms => new Promise(r => setTimeout(r, ms));
const longZero = id => '0x' + BigInt(id.split('.')[2]).toString(16).padStart(40, '0');
const txPath = id => { const [a, t] = String(id).split('@'); const [s, n] = t.split('.'); return `${a}-${s}-${n.padStart(9, '0')}`; };
// Reverts worth stopping for before the wallet opens. Anything else may only be the simulator's limits.
const STOP = ['No longer listed', 'Your own listing', 'Wrong amount', 'Not approved by teacher', 'Already added', 'Royalty max 10%',
  'Teacher only', 'Creator only', 'Pool not empty', 'Price needed', 'Offer needed', 'Not your offer', 'Offer is gone', 'Your own offer',
  'No pool', 'Already in pool', 'Not in pool', 'Pool empty'];
const GAS = { buy: 700000, acceptOffer: 700000, draw: 1800000, submit: 500000, list: 400000, deposit: 500000 };

export class Chain {
  constructor({ projectId, contractId }) {
    Object.assign(this, { projectId, contractId, live: true, account: null });
    this.S = { cols: [], sales: [], bids: [], acts: [], owner: null };
    this.ids = new Map(); this.allow = new Map(); this.last = null;
  }

  // ---------- reading ----------
  async get(path, body) {
    for (let i = 0; ; i++) {
      let r;
      try { r = await fetch(path.startsWith('http') ? path : MIRROR + path, body && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
      catch (e) { if (i > 2) throw new Error('Cannot reach the Hedera testnet mirror node. Check that the school network allows testnet.mirrornode.hedera.com.'); await sleep(700 * (i + 1)); continue; }
      if ((r.status === 429 || r.status >= 500) && i < 4) { await sleep(600 * 2 ** i + Math.random() * 400); continue; }
      const j = await r.json().catch(() => ({}));
      if (r.ok) return j;
      const m = j._status?.messages?.[0] || {};
      const e = new Error(m.detail || m.message || 'Mirror node error ' + r.status); e.status = r.status; e.detail = m.detail || ''; throw e;
    }
  }
  async all(path, key, max = 10) {
    const out = []; let next = '/api/v1' + path;
    while (next && max--) { const j = await this.get(next); out.push(...j[key]); next = j.links?.next; }
    return out;
  }
  async view(fn, ...args) {
    const r = await this.get('/api/v1/contracts/call', { to: longZero(this.contractId), data: iface.encodeFunctionData(fn, args), block: 'latest', estimate: false });
    return iface.decodeFunctionResult(fn, r.result)[0];
  }
  id(addr) {
    const a = addr.toLowerCase();
    if (/^0x0+$/.test(a)) return Promise.resolve(null);
    if (a.startsWith('0x' + '0'.repeat(24))) return Promise.resolve('0.0.' + BigInt(a));
    if (!this.ids.has(a)) { const p = this.get('/api/v1/accounts/' + a + '?transactions=false').then(j => j.account); p.catch(() => this.ids.delete(a)); this.ids.set(a, p); }
    return this.ids.get(a);
  }
  async pages(fn, map) {
    const out = [];
    for (;;) { const p = await this.view(fn, out.length); out.push(...p); if (p.length < 200) break; }
    return (await Promise.all(out.map(map))).filter(Boolean);
  }
  async parse(logs) {
    return (await Promise.all(logs.map(async l => {
      try {
        const [kind, cid, serial, amount, from, to] = iface.parseLog({ topics: l.topics, data: l.data }).args, k = +String(kind);
        return { kind: k, cid: +String(cid), serial: +String(serial), amount: +String(amount), from: await this.id(from), to: await this.id(to), ts: +l.timestamp, key: l.timestamp + ':' + l.index };
      } catch { return null; }
    }))).filter(Boolean);
  }
  async allActs() { return this.parse(await this.all(`/contracts/${this.contractId}/results/logs?limit=100&order=desc`, 'logs', 40)); }
  // Polling costs one request unless something happened, so a whole class can share one school address.
  async refresh(full) {
    const j = await this.get(`/api/v1/contracts/${this.contractId}/results/logs?limit=100&order=desc`);
    const top = j.logs[0] ? j.logs[0].timestamp + ':' + j.logs[0].index : 'none';
    if (!full && top === this.last) return false;
    const S = this.S, acts = await this.parse(j.logs);
    const known = new Set(S.acts.map(a => a.key)), touched = new Set(acts.filter(a => !known.has(a.key)).map(a => a.cid));
    for (const a of acts) if (!known.has(a.key) && a.from) this.allow.delete(a.from);
    if (!S.owner) S.owner = await this.id(await this.view('owner'));
    const [raw, sales, bids] = await Promise.all([
      this.view('getCols'),
      this.pages('getSales', async (s, id) => +String(s.price) ? { id, seller: await this.id(s.seller), cid: +String(s.cid), serial: +String(s.serial), price: +String(s.price) } : null),
      this.pages('getBids', async (b, id) => +String(b.amount) ? { id, bidder: await this.id(b.bidder), cid: +String(b.cid), serial: +String(b.serial), amount: +String(b.amount) } : null),
    ]);
    const cols = await Promise.all([...raw].map(async (c, cid) => {
      const was = S.cols[cid], base = { cid, token: await this.id(c.token), ok: c.ok, royaltyBps: +String(c.royaltyBps), creator: await this.id(c.creator), poolPrice: +String(c.poolPrice) };
      if (was && !touched.has(cid) && !full) return { ...was, ...base };
      try {
        const [t, nfts, pool] = await Promise.all([
          was ? { name: was.name, symbol: was.symbol } : this.get('/api/v1/tokens/' + base.token),
          this.all(`/tokens/${base.token}/nfts?limit=100&order=asc`, 'nfts'),
          this.view('getPool', cid),
        ]);
        return { ...base, name: t.name, symbol: t.symbol,
          nfts: nfts.filter(n => !n.deleted).map(n => ({ serial: n.serial_number, owner: n.account_id, meta: atob(n.metadata || ''), spender: n.spender })),
          pool: await Promise.all([...pool].map(async e => ({ seller: await this.id(e.seller), serial: +String(e.serial) }))) };
      } catch (e) { return { ...base, name: was?.name || base.token, symbol: was?.symbol || '', nfts: was?.nfts || [], pool: was?.pool || [], broken: e.message }; }
    }));
    Object.assign(S, { cols, sales, bids, acts });
    const sellers = new Set([...sales, ...cols.flatMap(c => c.pool)].map(x => x.seller));
    await Promise.all([...sellers].map(async a => { if (!this.allow.has(a)) this.allow.set(a, new Set((await this.all(`/accounts/${a}/allowances/nfts?limit=100`, 'allowances').catch(() => [])).filter(x => x.approved_for_all && x.spender === this.contractId).map(x => x.token_id))); }));
    this.last = top;
    return true;
  }
  mayMove(col, serial, who) {
    const n = col.nfts.find(x => x.serial === serial);
    return !!n && n.owner === who && (n.spender === this.contractId || !!this.allow.get(who)?.has(col.token) || (who === this.account && !!this.M?.all.has(col.token)));
  }
  async me() {
    if (!this.account) return (this.M = null);
    const a = this.account;
    const [acc, toks, allow, tx] = await Promise.all([
      this.get(`/api/v1/accounts/${a}?transactions=false`), this.all(`/accounts/${a}/tokens?limit=100`, 'tokens'),
      this.all(`/accounts/${a}/allowances/nfts?limit=100`, 'allowances').catch(() => []),
      this.get(`/api/v1/transactions?account.id=${a}&limit=50&order=desc`),
    ]);
    this.key = acc.key;
    const mine = new Set(allow.filter(x => x.approved_for_all && x.spender === this.contractId).map(x => x.token_id));
    this.allow.set(a, mine);
    return (this.M = { balance: acc.balance.balance, assoc: new Set(toks.map(t => t.token_id)), all: mine,
      history: tx.transactions.filter(t => t.transaction_id.startsWith(a + '-')&&!t.nonce).map(t => ({ id: t.transaction_id.replace(/^([\d.]+)-(\d+)-(\d+)$/, '$1@$2.$3'), type: t.name, ok: t.result === 'SUCCESS', result: t.result, fee: t.charged_tx_fee, ts: +t.consensus_timestamp })) });
  }

  // ---------- wallet ----------
  async init(onChange) {
    this.onChange = onChange;
    const url = location.origin;
    this.dc = new DAppConnector({ name: 'Tinybar Exchange (classroom, testnet)', description: 'Classroom NFT exchange on Hedera testnet', url, icons: [url + '/favicon.ico'] },
      LedgerId.TESTNET, this.projectId, Object.values(HederaJsonRpcMethod), [HederaSessionEvent.ChainChanged, HederaSessionEvent.AccountsChanged], [HederaChainId.Testnet]);
    await this.dc.init({ logger: 'error' });
    const c = this.dc.walletConnectClient;
    for (const ev of ['session_delete', 'session_expire', 'session_update']) c?.on(ev, () => setTimeout(() => { this.sync(); onChange(); }, 50));
    this.sync();
  }
  sync() { this.signer = this.dc.signers.at(-1) || null; this.account = this.signer ? this.signer.getAccountId().toString() : null; if (!this.account) this.M = null; }
  hasExtension() { return !!this.dc?.extensions.find(e => /hashpack/i.test(e.name || '') && e.available); }
  async connect(qr) {
    const x = !qr && this.dc.extensions.find(e => /hashpack/i.test(e.name || '') && e.available);
    if (x) await this.dc.connectExtension(x.id); else await this.dc.openModal(undefined, true);
    this.sync();
    if (!this.account) throw new Error('HashPack did not share a testnet account. In HashPack, switch to your testnet account and connect again.');
  }
  async disconnect() { try { await this.dc.disconnectAll(); } catch {} this.signer = this.account = this.M = null; }

  // ---------- writing ----------
  async callTx(fn, args, value = 0) {
    const data = iface.encodeFunctionData(fn, args); let gas = GAS[fn] || 350000;
    try {
      const r = await this.get('/api/v1/contracts/call', { to: longZero(this.contractId), from: longZero(this.account), data, value, estimate: true, gas: 5000000, block: 'latest' });
      gas = Math.max(120000, Math.ceil(Number(BigInt(r.result)) * 1.35));
    } catch (e) { const hit = STOP.find(s => (e.detail || '').includes(s) || e.message.includes(s)); if (hit) throw new Error(hit); }
    const t = new ContractExecuteTransaction().setContractId(ContractId.fromString(this.contractId)).setGas(gas).setFunctionParameters(Uint8Array.from(data.slice(2).match(/../g), h => parseInt(h, 16)));
    return value ? t.setPayableAmount(Hbar.fromTinybars(value)) : t;
  }
  build(op, a) {
    const me = this.account, sp = this.contractId, nft = () => new NftId(TokenId.fromString(a.token), a.serial);
    const pub = () => this.key._type === 'ED25519' ? PublicKey.fromStringED25519(this.key.key) : PublicKey.fromStringECDSA(this.key.key);
    switch (op) {
      case 'associate': return new TokenAssociateTransaction().setAccountId(me).setTokenIds([a.token]);
      case 'approve': return a.all ? new AccountAllowanceApproveTransaction().approveTokenNftAllowanceAllSerials(a.token, me, AccountId.fromString(sp)) : new AccountAllowanceApproveTransaction().approveTokenNftAllowance(nft(), me, AccountId.fromString(sp));
      case 'revoke': return a.all ? new AccountAllowanceApproveTransaction().deleteTokenNftAllowanceAllSerials(a.token, me, AccountId.fromString(sp)) : new AccountAllowanceDeleteTransaction().deleteAllTokenNftAllowances(nft(), me);
      case 'list': return this.callTx('list', [a.cid, a.serial, a.price]);
      case 'unlist': return this.callTx('unlist', [a.cid, a.serial]);
      case 'buy': return this.callTx('buy', [a.id], a.price);
      case 'offer': return this.callTx('offer', [a.cid, a.serial], a.price);
      case 'cancelOffer': return this.callTx('cancelOffer', [a.id]);
      case 'acceptOffer': return this.callTx('acceptOffer', [a.id]);
      case 'deposit': return this.callTx('deposit', [a.cid, a.serial]);
      case 'withdraw': return this.callTx('withdraw', [a.cid, a.serial]);
      case 'draw': return this.callTx('draw', [a.cid], a.price);
      case 'submit': return this.callTx('submit', [longZero(a.token), a.royaltyBps, a.poolPrice]);
      case 'setOk': return this.callTx('setOk', [a.cid, a.ok]);
      case 'setPoolPrice': return this.callTx('setPoolPrice', [a.cid, a.price]);
      case 'create': return new TokenCreateTransaction().setTokenName(a.name).setTokenSymbol(a.symbol).setTokenType(TokenType.NonFungibleUnique).setSupplyType(TokenSupplyType.Finite).setMaxSupply(a.max).setInitialSupply(0).setDecimals(0).setTreasuryAccountId(me).setSupplyKey(pub()).setAutoRenewAccountId(me).setMaxTransactionFee(new Hbar(60));
      case 'mint': return new TokenMintTransaction().setTokenId(a.token).setMetadata(a.metas.map(m => new TextEncoder().encode(m))).setMaxTransactionFee(new Hbar(20));
      case 'fileCreate': return new FileCreateTransaction().setKeys([pub()]).setContents(HEX.slice(0, CHUNK)).setMaxTransactionFee(new Hbar(20));
      case 'fileAppend': return new FileAppendTransaction().setFileId(FileId.fromString(a.file)).setChunkSize(CHUNK).setContents(HEX.slice(a.i * CHUNK, (a.i + 1) * CHUNK)).setMaxTransactionFee(new Hbar(20));
      case 'deploy': return new ContractCreateTransaction().setBytecodeFileId(FileId.fromString(a.file)).setGas(3500000).setAutoRenewAccountId(me).setMaxTransactionFee(new Hbar(60));
    }
  }
  static parts = Math.ceil(HEX.length / CHUNK);
  async exec(op, args, on = () => {}) {
    if (!this.signer) throw new Error('Connect HashPack first.');
    if (['create', 'fileCreate'].includes(op) && !this.key) await this.me();
    const tx = await this.build(op, args);
    tx.setNodeAccountIds([new AccountId(3 + Math.floor(Math.random() * 5))]);
    await tx.freezeWithSigner(this.signer);
    let id = tx.transactionId.toString(), stop = false;
    on('wallet', id);
    const sent = tx.executeWithSigner(this.signer).then(r => { on('sent', id = r?.transactionId?.toString() || id); return this.confirm(id, () => stop, 60); });
    // If the wallet's reply gets lost, the ledger still knows. Watch it as well.
    const seen = this.confirm(id, () => stop, 180).catch(e => { if (e.final) throw e; return new Promise(() => {}); });
    try { return await Promise.race([sent, seen]); }
    catch (e) {
      const m = String(e?.message || e?.data || JSON.stringify(e) || e);
      if (/reject|declin|cancel/i.test(m) && !e.final) throw new Error('You rejected this in HashPack, so nothing was sent and nothing was charged.');
      if (/INSUFFICIENT_(PAYER|ACCOUNT)_BALANCE/.test(m)) throw new Error('Not enough test HBAR in this account. Get more from the faucet.');
      throw e?.message ? e : new Error(m);
    } finally { stop = true; }
  }
  async confirm(id, stopped, tries) {
    for (let i = 0; i < tries && !stopped(); i++) {
      await sleep(i ? 2000 : 2500);
      let j; try { j = await this.get('/api/v1/transactions/' + txPath(id)); } catch (e) { if (e.status === 404) continue; throw e; }
      const t = j.transactions?.[0]; if (!t) continue;
      if (t.result !== 'SUCCESS') {
        let why = t.result;
        try { const m = (await this.get('/api/v1/contracts/results/' + txPath(id))).error_message; if (m?.startsWith('0x08c379a0')) why = iface.parseError(m)?.args?.[0] || new TextDecoder().decode(Uint8Array.from(m.slice(138).match(/../g), h => parseInt(h, 16))).replace(/\0/g, ''); else if (m) why = m; } catch {}
        const e = new Error('The network recorded this transaction as failed: ' + why); e.final = true; e.txId = id; throw e;
      }
      return { id, entity: t.entity_id, fee: t.charged_tx_fee, got: j.transactions.flatMap(x => x.nft_transfers || []).filter(n => n.receiver_account_id === this.account).map(n => ({ token: n.token_id, serial: n.serial_number })) };
    }
    const e = new Error('No result from the network yet. Check HashPack history before you try again, because it may still have gone through.'); e.txId = id; throw e;
  }
}
window.Chain = Chain;
