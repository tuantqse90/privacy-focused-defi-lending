# Hướng Dẫn Sử Dụng ShadowLend

> Hướng dẫn toàn diện dành cho người dùng ShadowLend — lớp privacy middleware cho DeFi lending trên Monad.

---

## Mục lục

1. [Giới thiệu ShadowLend](#1-giới-thiệu-shadowlend)
2. [Các khái niệm cốt lõi](#2-các-khái-niệm-cốt-lõi)
3. [Bắt đầu sử dụng](#3-bắt-đầu-sử-dụng)
4. [Giao diện chính](#4-giao-diện-chính)
5. [Deposit — Gửi collateral](#5-deposit--gửi-collateral)
6. [Borrow — Vay token](#6-borrow--vay-token)
7. [Repay — Trả nợ](#7-repay--trả-nợ)
8. [Withdraw — Rút collateral](#8-withdraw--rút-collateral)
9. [Dashboard — Xem tổng quan](#9-dashboard--xem-tổng-quan)
10. [Settings — Cài đặt](#10-settings--cài-đặt)
11. [Mẹo bảo mật & privacy](#11-mẹo-bảo-mật--privacy)
12. [Câu hỏi thường gặp (FAQ)](#12-câu-hỏi-thường-gặp-faq)

---

## 1. Giới thiệu ShadowLend

### ShadowLend là gì?

ShadowLend là một lớp **privacy middleware** bao bọc các giao thức lending trên Monad (Morpho V2, Curvance, TownSquare). Thay vì tương tác trực tiếp với lending protocol — nơi mọi thông tin đều công khai trên blockchain — bạn tương tác qua ShadowLend để bảo vệ quyền riêng tư.

### Tại sao cần privacy?

Trên DeFi thông thường, **tất cả đều public**:

- **Địa chỉ ví** — ai cũng biết bạn là ai (hoặc ít nhất biết ví nào đang thao tác)
- **Số tiền** — mọi người thấy bạn gửi/vay/rút bao nhiêu
- **Vị thế lending** — ai cũng biết collateral, debt, health factor của bạn
- **Liên kết giao dịch** — có thể theo dõi dòng tiền từ deposit đến withdraw

Điều này tạo ra rủi ro: front-running, targeted phishing, MEV extraction, và mất quyền riêng tư tài chính.

### ShadowLend giấu những gì?

| Thông tin | DeFi thường | ShadowLend |
|-----------|-------------|------------|
| Danh tính (địa chỉ ví) | Public | Ẩn |
| Số tiền gửi/vay/rút | Public | Ẩn |
| Vị thế lending (collateral, debt) | Public | Ẩn |
| Liên kết giữa deposit và withdraw | Có thể truy vết | Không liên kết được |

### Non-custodial — Bạn giữ quyền kiểm soát

ShadowLend hoạt động theo mô hình **non-custodial**:

- Bạn giữ **secret key** duy nhất — không ai khác có
- Hệ thống **không thể đóng băng hoặc tịch thu** quỹ của bạn
- Bạn luôn có thể tự gửi giao dịch (self-relay) mà không cần qua bên trung gian
- Smart contract được verify on-chain bằng Zero-Knowledge proof — không cần trust bên thứ ba

---

## 2. Các khái niệm cốt lõi

### Note

**Note** là đại diện cho vị thế lending của bạn trong hệ thống. Mỗi note chứa thông tin về collateral, debt, asset, và protocol — nhưng tất cả đều được mã hóa. Note hoạt động theo mô hình **UTXO** (Unspent Transaction Output): khi bạn thực hiện thao tác (vay, trả nợ, rút), note cũ bị huỷ (nullify) và note mới được tạo ra.

### Commitment

**Commitment** là một hash ẩn danh của note, được lưu trên blockchain. Nó chứng minh note tồn tại nhưng không tiết lộ nội dung bên trong. Chỉ người có secret key mới có thể "mở" commitment để đọc thông tin note.

### Nullifier

**Nullifier** là một giá trị duy nhất cho mỗi note, dùng để **chống double-spend** (tiêu hai lần). Khi bạn sử dụng note (vay, rút, trả nợ), nullifier được công bố on-chain. Nếu ai đó cố sử dụng lại note đã tiêu, hệ thống sẽ phát hiện qua nullifier trùng lặp và từ chối giao dịch.

### ZK Proof (Zero-Knowledge Proof)

**ZK Proof** cho phép bạn chứng minh rằng thao tác của bạn hợp lệ (ví dụ: "tôi có đủ collateral để vay") **mà không tiết lộ** số tiền cụ thể, danh tính, hay vị thế. Smart contract verify proof on-chain — nếu hợp lệ thì cho phép giao dịch, nếu không thì từ chối.

### Merkle Tree

**Merkle Tree** là cấu trúc dữ liệu chứa tất cả commitment trong hệ thống. Với độ sâu 20, cây có thể chứa hơn 1 triệu notes. Khi bạn tạo ZK proof, bạn chứng minh commitment của mình nằm trong cây mà không tiết lộ vị trí chính xác.

### Anonymity Set

**Anonymity Set** là nhóm người dùng có cùng denomination (mức tiền). Hệ thống không thể phân biệt ai là ai trong nhóm này. Anonymity set càng lớn, privacy càng mạnh — vì vậy ShadowLend sử dụng denomination cố định.

### Denomination (Mức tiền cố định)

Để tăng anonymity set, ShadowLend sử dụng các **denomination cố định**:

| Asset | Denomination |
|-------|-------------|
| ETH (WETH) | 0.1 / 1 / 10 / 100 ETH |
| Stablecoin (USDC) | 100 / 1,000 / 10,000 / 100,000 |

Khi tất cả deposit cùng một mức tiền, không ai phân biệt được deposit nào là của ai.

### Health Factor

**Health Factor** đo lường mức an toàn của vị thế vay:

```
Health Factor = (Giá trị collateral × Hệ số thanh lý) / Giá trị debt
```

- **> 1.5**: An toàn (xanh lá)
- **1.0 – 1.5**: Cảnh báo (vàng)
- **< 1.0**: Nguy hiểm — có thể bị liquidate (đỏ)

### Relayer

**Relayer** là dịch vụ gửi giao dịch thay bạn lên blockchain. Lợi ích:

- **Gasless**: Bạn không cần ETH để trả gas — relayer trả hộ và trừ phí nhỏ từ note
- **Ẩn danh**: Vì relayer gửi TX, địa chỉ ví của bạn không xuất hiện trên blockchain
- Bạn luôn có thể **tự gửi** (self-relay) nếu muốn — relayer là tuỳ chọn

---

## 3. Bắt đầu sử dụng

### Bước 1: Truy cập dApp

Mở trình duyệt và truy cập ShadowLend dApp. Giao diện hỗ trợ cả desktop và mobile.

### Bước 2: Kết nối ví

1. Nhấn nút **"Connect Wallet"** ở góc trên bên phải
2. Chọn ví của bạn: MetaMask, Coinbase Wallet, WalletConnect, hoặc các ví tương thích khác
3. Xác nhận kết nối trong ví

> **Lưu ý**: ShadowLend hoạt động trên mạng **Monad** (chain ID 143) và **Monad Testnet** (chain ID 10143). Nếu ví hiển thị "Wrong Network", hãy chuyển sang mạng Monad.

### Bước 3: Ký message để tạo privacy key

Sau khi kết nối ví, ShadowLend sẽ yêu cầu bạn ký một message:

1. Ví (ví dụ MetaMask) sẽ hiện popup yêu cầu ký chữ ký (signature)
2. **Ký message này không tốn gas** — đây chỉ là chữ ký off-chain
3. Chữ ký được dùng để derive (tạo ra) **privacy key** duy nhất của bạn

**Giải thích kỹ thuật**: Secret key = `keccak256(signature)`. Key này được dùng để mã hóa/giải mã notes của bạn. Không ai khác có key này trừ khi họ có quyền truy cập ví của bạn.

### Bước 4: Sẵn sàng sử dụng

Khi thấy thông báo **"Privacy key derived successfully"**, bạn đã sẵn sàng. Dashboard sẽ hiển thị và bạn có thể bắt đầu deposit, borrow, repay, hoặc withdraw.

---

## 4. Giao diện chính

### Thanh điều hướng (Navigation)

Thanh điều hướng nằm ở phía trên gồm 6 mục:

| Mục | Chức năng |
|-----|-----------|
| **Dashboard** | Tổng quan vị thế, notes, balances, lịch sử giao dịch |
| **Deposit** | Gửi collateral vào hệ thống |
| **Borrow** | Vay token dựa trên collateral |
| **Repay** | Trả nợ vay |
| **Withdraw** | Rút collateral ra |
| **Settings** | Cài đặt ví, cấu hình, key override |

### Theme (Giao diện sáng/tối)

Bên cạnh thanh điều hướng có nút **chuyển đổi theme**:

- **Dark** (mặc định): Nền tối tím Monad, chữ sáng — dễ nhìn ban đêm
- **Light**: Nền trắng, chữ tối — dễ đọc ban ngày

Nhấn nút để chuyển đổi. Cài đặt được lưu lại cho lần truy cập sau.

### Kết nối ví

Góc trên bên phải hiển thị trạng thái ví:

- **Chưa kết nối**: Nút "Connect Wallet"
- **Đã kết nối**: Hiển thị tên tài khoản và biểu tượng mạng

---

## 5. Deposit — Gửi collateral

Deposit là bước đầu tiên — bạn gửi token (collateral) vào ShadowLend để tạo note riêng tư.

### Các bước thực hiện

#### 1. Chọn asset

Chọn loại token muốn gửi từ dropdown:

- **WETH** (Wrapped ETH)
- **USDC**

Số dư ví của bạn sẽ hiển thị bên dưới.

#### 2. Chọn denomination hoặc nhập số tiền

Bạn có hai cách nhập số tiền:

**Cách 1 — Chọn denomination nhanh** (khuyến khích):

Nhấn vào một trong các nút denomination:

- ETH: **0.1 ETH** | **1 ETH** | **10 ETH** | **100 ETH**
- Stablecoin: **100** | **1K** | **10K** | **100K**

Khi nhấn, số tiền tương ứng sẽ được tự động điền vào ô nhập bên dưới. Nút đã chọn sẽ được highlight.

> **Mẹo**: Dùng denomination cố định giúp tăng anonymity set — nhiều người cùng deposit cùng mức tiền, khiến không ai phân biệt được deposit nào là của ai.

**Cách 2 — Nhập số tiền tuỳ ý**:

Gõ số tiền vào ô "Or enter custom amount". Khi gõ, denomination đã chọn (nếu có) sẽ bị bỏ chọn.

> **Lưu ý**: Số tiền tuỳ ý có anonymity yếu hơn vì ít người deposit cùng mức.

#### 3. Chọn protocol

Chọn giao thức lending muốn dùng:

- **Morpho V2**
- **Curvance**
- **TownSquare**

#### 4. Nhấn Deposit

Sau khi nhấn **"Deposit"**, flow xử lý gồm các bước:

1. **Generating ZK proof** — Hệ thống tạo ZK proof (có thanh tiến trình hiển thị %)
2. **Approve token** — MetaMask hiện popup yêu cầu approve token (cho phép contract chuyển token)
3. **Submit transaction** — MetaMask hiện popup thứ hai để xác nhận giao dịch deposit
4. **Confirming** — Đợi giao dịch được xác nhận trên blockchain
5. **Confirmed** — Thành công! Thông báo toast hiện lên

#### 5. Kết quả

Sau khi deposit thành công:

- **Note mới** xuất hiện trên Dashboard trong bảng "Your Notes"
- **Giao dịch** được ghi vào Transaction History
- **Anonymity set** có thể tăng (nếu dùng denomination cố định)

### Nếu gặp lỗi

Nếu xảy ra lỗi trong quá trình deposit, giao diện sẽ hiển thị thông báo lỗi kèm nút **"Retry"**. Nhấn Retry để thử lại từ đầu.

---

## 6. Borrow — Vay token

Sau khi đã deposit collateral, bạn có thể vay token dựa trên giá trị collateral.

### Các bước thực hiện

#### 1. Chọn note

Chọn note có collateral từ dropdown. Mỗi note hiển thị:

```
{commitment viết tắt} — {số lượng} collateral
```

#### 2. Nhập số tiền vay (Borrow Amount)

Gõ số tiền muốn vay. Đảm bảo health factor sau khi vay vẫn > 1.0 (khuyến khích > 1.5).

#### 3. Nhập địa chỉ nhận (Recipient Address)

Nhập địa chỉ ví sẽ nhận token vay. Đây phải là địa chỉ Ethereum hợp lệ (bắt đầu bằng `0x`, 40 ký tự hex).

> **Mẹo privacy**: Dùng một địa chỉ mới, không liên kết với địa chỉ deposit, để tăng privacy.

#### 4. Nhấn Borrow

Flow xử lý:

1. **Generating ZK proof** — Tạo proof chứng minh bạn sở hữu note và health factor đủ
2. **Submit transaction** — Xác nhận trên MetaMask
3. **Confirming** → **Confirmed**

### Lưu ý quan trọng

- **Health factor phải đủ**: Nếu số tiền vay quá nhiều so với collateral, giao dịch sẽ bị revert
- Note cũ bị nullify và note mới (với debt) được tạo ra
- Relayer trừ phí nhỏ từ note (nếu dùng relayer)

---

## 7. Repay — Trả nợ

Trả một phần hoặc toàn bộ debt để tăng health factor hoặc mở khoá collateral.

### Các bước thực hiện

#### 1. Chọn note có debt

Dropdown chỉ hiển thị các note có debt > 0:

```
{commitment viết tắt} — Debt: {số tiền nợ}
```

#### 2. Xem số dư wallet

Sau khi chọn note, giao diện hiển thị số dư token nợ trong ví bạn (ví dụ: USDC balance nếu nợ USDC).

#### 3. Nhập số tiền trả

Gõ số tiền muốn trả hoặc nhấn nút **"Max"** để trả toàn bộ debt.

> **Lưu ý**: Số tiền trả không được vượt quá số debt hiện tại.

#### 4. Nhấn Repay

Flow xử lý:

1. **Generating ZK proof**
2. **Approve token** — Cho phép contract chuyển token trả nợ từ ví
3. **Submit transaction** — Xác nhận trên MetaMask
4. **Confirming** → **Confirmed**

Sau khi repay thành công, note được cập nhật với debt giảm và health factor tăng.

---

## 8. Withdraw — Rút collateral

Rút một phần hoặc toàn bộ collateral ra khỏi ShadowLend.

### Các bước thực hiện

#### 1. Chọn note

Chọn note muốn rút từ dropdown:

```
{commitment viết tắt} — {số lượng} available
```

#### 2. Nhập số tiền rút

Gõ số tiền muốn rút. Số tiền không được vượt quá collateral trong note.

#### 3. Nhập địa chỉ nhận (Recipient Address)

Nhập địa chỉ ví sẽ nhận collateral. Giống như borrow, đây phải là địa chỉ Ethereum hợp lệ.

> **Cảnh báo privacy**: **Không nên** rút về cùng địa chỉ đã deposit! Điều này tạo liên kết giữa deposit và withdraw, phá vỡ privacy.

#### 4. Nhấn Withdraw

Flow xử lý:

1. **Generating ZK proof**
2. **Submit transaction** — Xác nhận trên MetaMask
3. **Confirming** → **Confirmed**

### Lưu ý quan trọng

- **Nếu có debt**: Bạn phải trả hết debt trước hoặc đảm bảo health factor vẫn > 1.0 sau khi rút
- **Nếu không có debt**: Có thể rút toàn bộ collateral
- Note cũ bị nullify. Nếu rút một phần, note mới với collateral còn lại được tạo

---

## 9. Dashboard — Xem tổng quan

Dashboard là trang chính hiển thị toàn bộ thông tin vị thế của bạn.

### Stats Cards (4 thẻ thống kê)

| Thẻ | Ý nghĩa |
|-----|---------|
| **Active Notes** | Số lượng note đang hoạt động |
| **Total Collateral** | Tổng giá trị collateral của tất cả notes |
| **Total Debt** | Tổng giá trị nợ của tất cả notes |
| **Anonymity Set** | Kích thước nhóm ẩn danh + badge mức độ (Strong/Moderate/Weak) |

### Wallet Balances (2 thẻ số dư)

| Thẻ | Ý nghĩa |
|-----|---------|
| **WETH Balance** | Số dư WETH trong ví (số thực, cập nhật trực tiếp) |
| **USDC Balance** | Số dư USDC trong ví (2 chữ số thập phân) |

### Your Notes (Bảng notes)

Bảng liệt kê tất cả notes của bạn với các cột:

| Cột | Mô tả |
|-----|-------|
| **Commitment** | Mã commitment viết tắt |
| **Asset** | Loại token (WETH, USDC) |
| **Amount** | Số lượng collateral |
| **Debt** | Số tiền nợ (hoặc trống nếu không có) |
| **Status** | Trạng thái: active (xanh), spent (xám), pending (vàng) |

**Click vào một note** để mở **Note Detail Panel** bên dưới, hiển thị thông tin chi tiết:

- **Commitment** đầy đủ (hex)
- **Asset** address
- **Collateral** amount
- **Debt** amount (hoặc "None")
- **Health Factor** (nếu có debt) — mã màu: xanh (an toàn), vàng (cảnh báo), đỏ (nguy hiểm)
- **Protocol** name (Morpho V2, Curvance, TownSquare)
- **Leaf Index** (vị trí trong Merkle tree)
- **Status** badge

Nhấn lại note đó hoặc nút đóng để ẩn panel.

### Transaction History (Lịch sử giao dịch)

Bảng ghi lại tất cả giao dịch với các cột:

| Cột | Mô tả |
|-----|-------|
| **Type** | Loại: deposit, borrow, repay, withdraw, liquidate (mỗi loại có màu riêng) |
| **Tx Hash** | Hash giao dịch on-chain |
| **Status** | pending, confirmed, failed |
| **Time** | Thời gian giao dịch |

### Đồng bộ dữ liệu

- Dashboard **tự động refresh** mỗi 30 giây
- Nhấn nút **Refresh** để đồng bộ thủ công
- Dữ liệu TX history được lưu trong localStorage — vẫn còn khi đóng trình duyệt

---

## 10. Settings — Cài đặt

### Wallet Connection

- Hiển thị trạng thái kết nối: **Connected** (xanh) hoặc **Not Connected**
- Nếu đã kết nối: hiển thị địa chỉ ví và nút **"Disconnect Wallet"** (đỏ)
- Nếu chưa kết nối: nút **"Connect Wallet"**

### Manual Key Override

Dành cho nhà phát triển và mục đích testing:

- Nhập secret key (hex, bắt đầu bằng `0x`) vào ô password
- Nhấn **"Set Key"** để override privacy key hiện tại
- Nếu format sai, hiển thị lỗi

> **Cảnh báo**: Tính năng này chỉ dành cho development. Trong sử dụng bình thường, hãy để hệ thống tự derive key từ chữ ký ví.

### Configuration (Cấu hình)

Hiển thị thông tin cấu hình hệ thống (chỉ đọc):

| Mục | Mô tả |
|-----|-------|
| **RPC URL** | Địa chỉ RPC node đang kết nối |
| **Vault Address** | Địa chỉ smart contract PrivacyVault |
| **Relayer URL** | Địa chỉ relayer service (hoặc "Not configured") |
| **Indexer URL** | Địa chỉ indexer service |

### Transaction History

Liệt kê tất cả giao dịch đã thực hiện, mỗi dòng gồm: type, status, timestamp. Nếu chưa có giao dịch, hiển thị "No transactions yet".

---

## 11. Mẹo bảo mật & privacy

### Tăng anonymity

1. **Luôn dùng denomination cố định** khi deposit (0.1/1/10/100 ETH). Số tiền tuỳ ý dễ bị nhận dạng.

2. **Đợi nhiều người cùng deposit** trước khi withdraw. Anonymity set cần đủ lớn — nếu chỉ có bạn deposit 10 ETH rồi rút ngay, ai cũng biết là bạn.

3. **Dùng relayer** thay vì self-relay. Khi dùng relayer, địa chỉ ví của bạn không xuất hiện on-chain. Self-relay tiết lộ msg.sender.

4. **Không gửi withdraw về cùng address deposit**. Đây là sai lầm phổ biến nhất — tạo liên kết trực tiếp giữa hai giao dịch.

5. **Dùng nhiều denomination nhỏ** thay vì một denomination lớn. Ví dụ: 10 lần deposit 1 ETH tốt hơn 1 lần deposit 10 ETH (anonymity set 1 ETH thường lớn hơn).

### Bảo vệ secret key

6. **Backup secret key an toàn**. Secret key được derive từ signature — nếu mất quyền truy cập ví gốc, bạn mất luôn key và funds. Lưu ở nơi an toàn (offline, encrypted).

7. **Không chia sẻ secret key** cho bất kỳ ai. Ai có key sẽ thấy và kiểm soát tất cả notes của bạn.

8. **Cẩn thận phishing**. ShadowLend chỉ yêu cầu ký message một lần khi kết nối. Nếu có popup yêu cầu ký bất thường, hãy từ chối.

### View keys

9. **View keys là tuỳ chọn**, chỉ dùng khi cần compliance disclosure. View key cho phép bên thứ ba (ví dụ auditor) xem thông tin note mà không kiểm soát funds.

10. View key có nhiều cấp: **full** (xem tất cả) và **scoped** (xem một phần). Chỉ cấp quyền tối thiểu cần thiết.

---

## 12. Câu hỏi thường gặp (FAQ)

### "Tôi mất secret key thì sao?"

**Funds sẽ bị mất vĩnh viễn.** ShadowLend là non-custodial — không ai có thể khôi phục key cho bạn. Secret key được derive từ signature của ví, nên miễn là bạn còn quyền truy cập ví gốc, bạn có thể derive lại key bằng cách kết nối và ký lại message.

Nếu mất cả ví gốc: **funds không thể recover**. Hãy luôn backup seed phrase của ví.

### "Denomination khác số tiền tôi muốn gửi thì sao?"

Bạn có hai lựa chọn:

1. **Chia thành nhiều deposits** (khuyến khích): Ví dụ muốn gửi 25 ETH → deposit 10 ETH + 10 ETH + 1 ETH + 1 ETH + 1 ETH + 1 ETH + 1 ETH = 25 ETH qua 7 giao dịch.

2. **Dùng custom amount**: Nhập trực tiếp 25 ETH. Nhanh hơn nhưng privacy yếu hơn vì ít người deposit cùng mức.

### "Health factor là bao nhiêu thì an toàn?"

| Health Factor | Đánh giá | Khuyến nghị |
|--------------|----------|------------|
| > 2.0 | Rất an toàn | Yên tâm |
| 1.5 – 2.0 | An toàn | OK nhưng theo dõi giá |
| 1.0 – 1.5 | Cảnh báo | Nên repay bớt hoặc thêm collateral |
| < 1.0 | Nguy hiểm | **Sẽ bị liquidate** — repay ngay! |

Khuyến nghị giữ health factor **trên 1.5** để có đệm an toàn khi giá biến động.

### "Ai trả gas?"

Có hai chế độ:

- **Qua relayer** (mặc định): Relayer trả gas, sau đó trừ phí nhỏ trực tiếp từ note của bạn (được encode trong ZK proof). Bạn không cần giữ ETH cho gas.
- **Self-relay**: Bạn tự gửi giao dịch và trả gas bằng ETH trong ví. Dùng khi relayer không hoạt động hoặc bạn muốn kiểm soát hoàn toàn.

Hiện tại trên dApp, giao dịch được gửi trực tiếp từ ví (self-relay qua MetaMask).

### "ShadowLend có thể bị hack không?"

ShadowLend được thiết kế với nhiều lớp bảo mật:

- **Non-custodial**: Contract không giữ key — ngay cả nếu hệ thống bị compromise, attacker không lấy được funds
- **ZK proof verified on-chain**: Mọi thao tác đều phải qua proof verification trên smart contract — không thể giả mạo
- **Open-source & auditable**: Code công khai, có thể kiểm tra
- **Immutable verifiers**: Verification keys không thể thay đổi sau deployment (hoặc chỉ thay đổi qua timelock 48 giờ)

Tuy nhiên, không có hệ thống nào 100% an toàn. Rủi ro còn lại bao gồm: bug trong smart contract, lỗi trong ZK circuit, hoặc vulnerability trong dependency. Hãy chỉ sử dụng số tiền bạn chấp nhận mất được.

### "Tôi muốn gửi nhiều loại token khác nhau làm collateral?"

Hiện tại, mỗi note chỉ chứa một loại asset (WETH hoặc USDC). Nếu muốn dùng cả hai, hãy tạo note riêng cho mỗi loại. Tính năng multi-collateral (nhiều loại token trong một note) đang được phát triển cho phiên bản sau.

### "Proof generation mất bao lâu?"

Thời gian tạo ZK proof phụ thuộc vào thiết bị:

| Thiết bị | Thời gian ước tính |
|----------|-------------------|
| Desktop mạnh | 3 – 5 giây |
| Laptop thường | 5 – 10 giây |
| Mobile | 10 – 20 giây |

Thanh tiến trình (progress bar) hiển thị % hoàn thành và thời gian còn lại.

---

*Tài liệu này được cập nhật lần cuối vào ngày 27/02/2026. Nếu có câu hỏi hoặc phản hồi, vui lòng liên hệ đội ngũ phát triển ShadowLend.*
