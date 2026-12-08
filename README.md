# Solana Predict — 预测市场应用（Solana Perps & Prediction Markets Hackathon）

> **一句话**：在 Solana devnet 上，用 pm-AMM 引擎做 YES/NO 预测市场：任何人都能创建市场、买卖
> YES/NO、提供流动性，赢家按 1 mUSDC / 赢 token 领奖。**全程 devnet，只用测试币，不碰主网、不花真钱。**

- 底座：[sparkfun-labs/pm-amm](https://github.com/sparkfun-labs/pm-amm)（MIT），程序 ID
  `GV1FMGHRYBjQLaghE5fnGuYCuCcpdt3GD5xEX3TwN16y`，mUSDC mint
  `3WQ8hCqTNwjrh8WzE2XyoZoUrd1miPcwWfMkmFPUMEWZ`（6 位小数）
- SDK：`@pm-amm/sdk` **0.2.0**（npm）
- 提交截止：**2026-12-09 05:00 CST**；主赛道 $50,000 现金；PREDICT Spark $1,000 专项奖（投资不是现金）要求 pm-AMM 是产品核心

## 黑客松期间新增了什么

本应用是本次黑客松从零搭建的完整产品（`app/`，Next.js 15 + React 19 + wallet-adapter），不是 pm-amm
参考前端的复制：

| 模块 | 文件 | 说明 |
|---|---|---|
| 钱包接入（devnet） | `src/components/solana-provider.tsx`、`wallet-bar.tsx` | Phantom / Solflare（devnet），另有一键 burner 钱包（浏览器内临时 keypair，localStorage，只装 devnet 测试币，评委不用装钱包就能交易） |
| 测试币水龙头 | `wallet-bar.tsx` → `claimFaucet()` | 调 pm-amm 官方托管水龙头 `POST https://pm-amm-devnet.vercel.app/api/faucet`，每次 1,000 mUSDC（+ 低余额钱包滴 devnet SOL），无需任何密钥 |
| 市场列表 | `src/app/page.tsx`、`src/components/market-card.tsx` | `fetchAllMarkets(443)` 拉全链市场，分 Active / Resolved / My markets，15 秒刷新；首页讲清产品故事（为什么是 Solana、为什么是 pm-AMM、给谁用） |
| 创建市场 | `src/app/create/page.tsx`、`src/lib/presets.ts` | 6 个预设模板（见下）+ 自定义；创建即注入 50 mUSDC 种子流动性 |
| 交易 | `src/components/market-panels.tsx` → `TradePanel` | 买 YES/NO（mUSDC）、卖 YES/NO，链下报价用 `@pm-amm/sdk/math`（2% 手续费已计入报价），1% 滑点保护 |
| 做市 | `LpPanel` | 存入 mUSDC 做 LP、领 dC_t 残值（`claimLpResiduals`） |
| 结算与领奖 | `ResolvePanel` | 创建者到期后手动结算（`resolveMarket`）；赢家领奖（`claimWinnings`，1 mUSDC / 赢 token）；随时可 1 YES + 1 NO = 1 mUSDC 赎回（`redeemPair`） |
| 链上读写封装 | `src/lib/pm.ts`、`src/lib/constants.ts` | 客户端构建、价格公式（与 quickstart 同款）、余额、水龙头、burner、市场元数据（localStorage） |

**产品故事（为什么真实可用）**：加密世界每天都有可验证的事件——价格关口、ETF 资金流、网络是否宕机。
今天这些观点只能发在群聊里，Solana Predict 把它变成可交易的 YES/NO。为什么属于 Solana：
亚秒确认 + 约 $0.00025 手续费让 5 mUSDC 的小额押注成为可能（别的链上光手续费就超过赌注本身）；
pm-AMM 的时间衰减流动性让市场从第一分钟就有公允价、LP 随到期临近持续获利（dC_t），而不是被套利者抽干。
真实用户：想对冲事件风险的 Solana 交易者、拿自己生态打赌的社区成员、想给“会不会发生”定价的任何人。
**结算先上手动结算**：创建者到期后对照页面上写明的公开验证源手工结算（见“每步对应什么链上操作”），
不做预言机——这是 pm-amm 本身的设计（admin-only resolution），也是本次明确的范围选择。

### 预设市场（2026-12-08 约 11:00 CST 定价时核实）

当时 BTC ≈ **$47,300**（一周跌约 20%）、SOL ≈ **$59.30**（一周跌约 18%），以下阈值全部是“活”的、
未被决定的：

| 预设 | 判定方式 |
|---|---|
| BTC 在 12 月 15 日前收回 $50,000？ | 任一 UTC 日收盘（CoinGecko / Binance BTC/USDT）>$50,000 则 YES |
| SOL 在 12 月 15 日前站上 $70？ | Binance SOL/USDT 任一时刻 >$70 则 YES |
| BTC 在 12 月 15 日前跌破 $45,000？ | Binance BTC/USDT 任一时刻 <$45,000 则 YES |
| Solana 在 12 月 15 日前零宕机？ | status.solana.com 无宕机事件则 YES（Solana 生态市场） |
| 美国现货 BTC ETF 本周净流入？ | Farside 截至 12 月 12 日当周合计净流入为正则 YES（12 月 1–4 日已连续净流出，悬念真实） |
| DEMO：10 分钟市场 | 仅演示用，创建者到期后手工结算，**11 分钟走完创建→交易→结算→领奖全闭环** |

## 怎么跑起来

```bash
cd app
# Node 22（本机路径；系统自带 node 若 ≥20 也可用）
export PATH="$HOME/node22/node-v22.23.5-linux-x64/bin:$PATH"
npm install
npm run dev        # http://localhost:3000
```

不需要 `.env.local`：四个 `NEXT_PUBLIC_*` 默认值就是 devnet（见 `.env.local.example`）。
生产部署也不需要任何密钥——水龙头走 pm-amm 的托管接口，本应用不持有 mint 权限。

## 演示脚本（给评委，约 11 分钟）

1. 打开首页，点 **Try without a wallet**（浏览器内生成临时 burner 钱包），再点
   **Get 1,000 mUSDC** 领测试币。不想用 burner 也可以连 Phantom，记得切到 devnet。
   注意：pm-amm 水龙头的 SOL 滴水已干（储备保护，返回 `sol: 0`），新 burner 钱包领到
   mUSDC 但没有 SOL、付不起手续费——页面会在这种情况下明确提示去
   [faucet.solana.com](https://faucet.solana.com) 领免费 devnet SOL（需要 GitHub 登录），
   领完回来再交易。
2. 点 **+ Create market** → 选 **DEMO: 10-minute market** → Create（链上 `initialize_market` + 50 mUSDC 种子流动性）。
3. 在市场页买 10 mUSDC 的 YES，再买 5 mUSDC 的 NO（链上 `swap`，价格沿 pm-AMM 曲线移动）。
4. 点 **Provide liquidity** 存 25 mUSDC（链上 `deposit_liquidity`）。
5. 等 10 分钟到期（或看倒计时），创建者点 **Resolve YES won**（链上 `resolve_market`）。
6. 点 **Claim winnings**（链上 `claim_winnings`，1 mUSDC / 赢 token）；或点 **Redeem pairs**
   把手里成对的 YES+NO 换回 mUSDC（链上 `redeem_pair`）。
7. 每笔交易右下角都有 Solscan 链接，可逐笔核对。

## 每步对应什么链上操作

| 界面操作 | SDK 调用 | 链上指令 | 备注 |
|---|---|---|---|
| 创建市场 | `client.send.createMarket({ name, durationSecs, initialPriceBps, depositUsdc: 50 })` | `initialize_market`（+ 首次 `deposit_liquidity` 同一笔） | 创建者 = authority = 结算人；市场最短 300 秒；名字 1–64 字节 |
| 买 YES / NO | `client.send.swap(market, "usdcToYes" \| "usdcToNo", amountMicro, minOutMicro)` | `swap` | 金额是 6 位小数 raw 单位；报价 `estimateSwapOutput(…, amountIn×0.98, side)`，minOut 再打 99 折（2% 手续费 + 1% 滑点，quickstart 同款） |
| 卖 YES / NO | `client.send.swap(market, "yesToUsdc" \| "noToUsdc", …)` | `swap` | 同上，卖出报价按输出打 97 折（见“未验证”） |
| 存入流动性 | `client.send.depositLiquidity(market, usdc)` | `deposit_liquidity` | 人类单位（50 = 50 mUSDC） |
| 领 LP 残值 | `client.send.claimLpResiduals(market)` | `claim_lp_residuals` | 领 dC_t 机制随时间释放的 YES+NO |
| 结算 | `client.send.resolveMarket(market, "yes" \| "no")` | `resolve_market` | 仅 authority、仅到期后；本应用不做预言机 |
| 领奖 | `client.send.claimWinnings(market)` | `claim_winnings` | 1 赢 token = 1 mUSDC |
| 成对赎回 | `client.send.redeemPair(market, amountMicro)` | `redeem_pair` | 1 YES + 1 NO = 1 mUSDC，随时可赎 |
| 读市场/价格 | `client.fetchAllMarkets(443)` / `fetchMarket(pda)` + `priceFromReserves` | — | `L_eff = L₀·√(T−t)`，与 quickstart 完全一致；`winningSide` 1=YES 胜、2=NO 胜（以参考前端为准） |

## 已验证 / 未验证（诚实标注）

- **已按文档与源码核实**：全部 SDK 调用签名（`packages/sdk/llms.txt`、`packages/sdk/README.md`）、
  quickstart 全链路源码（`examples/quickstart-devnet/index.cjs`：建市场、买 YES、报价公式、2% 手续费处理）、
  `winningSide` 编码（参考前端 `market-detail-panel.tsx` 等多处：1=YES、2=NO）、市场名是字节数组需解码、
  水龙头接口与限额（`DEVNET.md` §2）、市场最短 300 秒。
- **另一路子代理正在重跑 quickstart 做 SDK 全链路实测**，他的结论出来后以他的实测为准复核以下两点：
  1. **卖出方向（`yesToUsdc` / `noToUsdc`）的报价**：~~quickstart 只演示了买入；卖出沿用同一
     `estimateSwapOutput` 形状推导，未在 quickstart 里出现，首次真实卖出前需实测确认。~~
     **已实测修正（2026-12-08，证据 `work/demo_evidence_2026-12-08.md`）**：旧报价是错的——
     `estimateSwapOutput` 只实现 USDC→token 两个分支，拿它算卖出会把 1 YES 的 payout 高估 ~23 倍
     （旧报价 12.39 mUSDC，真实 ~0.52 mUSDC），第一次实测卖出即 `SlippageExceeded (6007)`。
     现按链上 `pm_math::compute_swap_output` 的 Yes/No→Usdc 分支重写（`sellOutputGross`，
     z 平移 `∓delta/L_eff`），并对**所有报价先做应计**（见下）。修正后实测卖 1 YES：
     报价 gross 529,042 micro，实收 523,752 micro = gross × 0.9900（与程序一致：创建者拿回
     一半 2% 手续费，净 99%），交易 finalized（slot 530690730）。
  2. **浏览器端 `AnchorProvider` + wallet-adapter 的组合**：写法照抄参考前端 `app/src/lib/pm-amm-client.ts`
     （`new AnchorProvider(connection, wallet, { commitment: "confirmed" })`），但未经本机实跑。
     **部分验证（2026-12-08）**：同一构造（`AnchorProvider` + `Wallet(keypair)`，即 burner 路径）
     已在 Node 实跑全闭环（建市场→买卖→做市→结算→领奖全部 finalized）；钱包适配器对象路径
     （Phantom 点击）仍需真浏览器点一次，未验证。
- **报价必须先算应计（2026-12-08 quickstart 教训）**：链上 swap 先跑 `accrue_first` 再定价，
  储备随 `L_eff` 缩水；用未应计储备报价在建市场 ~6 分钟后虚高约 13%，两次尝试都报
  `SlippageExceeded (6007)`。`quoteBuy` / `quoteSell` / 首页价格现一律先按
  `L_eff(now)/L_eff(lastAccrualTs)` 缩放储备再报价（`accruedReserves`，与 `accrual.rs`
  “reserves scale linearly with L_eff”一致）。
- **已完成（2026-12-08）**：`npm install` 与 `npm run dev` 已实跑，开发服务器 HTTP 200；11 分钟 DEMO 全闭环（建市场→买卖→做市→结算→领奖）全部 finalized，证据见 `work/demo_evidence_2026-12-08.md`。

## 红线（全部遵守）

- 只用 devnet：程序、mint、RPC、水龙头全部是 devnet 值；代码里**没有出现过主网 USDC mint**
  （`EPjFWdd5…`）与主网 RPC，不存在切主网的路径。
- 不碰主网、不花真钱：所有金额都是 mUSDC 测试币。
- 没有 fork PythMarkets（同届另一支参赛作品，无 LICENSE）；没有碰 Percolator。
- **没有任何私钥写进代码或仓库**：burner keypair 只存在用户浏览器 localStorage；临时 devnet 钱包
  `work/devnet-wallet.json`（另一路 quickstart 验证用）不被应用引用、不打印私钥。
- 推送与提交由用户决定：2026-12-08 用户授权推送到 GitHub 公开仓库占位；黑客松提交仍由用户最后定。

## 已验证与待办（2026-12-08）

- `npm install` 与 `npm run dev` 已实跑，开发服务器 HTTP 200；DEMO 全闭环全部 finalized。
- 卖出报价已实测修正（见上“已实测修正”）；钱包适配器对象路径（Phantom 点击）仍需真浏览器点一次，未验证。
- 待办：截图/录屏、Phantom 点击验证、quickstart 市场到期结算、next 升版后跑 `next build`、推送与提交。
