# K8 Coffee Roulette ☕

Ứng dụng đặt cà phê chung cho văn phòng: mỗi người tự chọn tên và đặt đồ uống, cả nhóm thấy hóa đơn chung theo thời gian thực. Ông Kim luôn trả cố định 500.000 VND; cuộc đua động vật chọn 2 người trả phần còn lại (người về đích thứ nhất và thứ hai).

## Thông tin dự án

- **GitHub repo:** https://github.com/K8-Prime/k8-coffee-roulette
- **Link công khai (Vercel):** https://k8-coffee-roulette.vercel.app
- **Host mode:** bấm biểu tượng khóa ở góc trên trang chính (hoặc mở `https://k8-coffee-roulette.vercel.app/host`, trang sẽ chuyển về trang chính và hỏi PIN)

Dùng Neon Postgres (qua Vercel Storage) để lưu order dùng chung cho nhiều người. Chuỗi kết nối `DATABASE_URL` chỉ nằm trên server, không gửi xuống trình duyệt.

## Cách chia sẻ link

Gửi link trang chủ vào nhóm Zalo/Kakao. Mỗi người mở link trên điện thoại, chọn tên mình, rồi chọn đồ uống và bấm **Submit order**. Không cần đăng nhập.

## Dùng mã PIN host

1. Bấm biểu tượng khóa trên trang chính, nhập mã PIN (biến môi trường `HOST_PIN` trên Vercel).
2. Sai PIN quá 5 lần trong 1 phút sẽ bị khóa tạm 1 phút.
3. Host có thể: khóa/mở khóa đơn (**Lock round** / **Unlock orders**), hủy cuộc đua (**Reset race**, để đua lại từ đầu), sửa hoặc xóa đơn của bất kỳ ai, và sửa giá.

## Bắt đầu vòng mới

Trong host mode, bấm **New round**. Vòng cũ được giữ lại trong mục **History** ở chế độ chỉ xem.

## Sửa giá

Trong host mode, mở **Edit prices**, tìm món rồi nhập giá mới và bấm **Save**. Có thể bấm **Reset** từng dòng hoặc **Reset to official menu** để về giá gốc. Đơn đã khóa không thay đổi khi sửa giá sau đó.

Giá menu lấy từ menu in của Starbucks Vietnam, hãy kiểm tra lại tại cửa hàng.

## Tự động deploy

Mỗi lần push code lên nhánh `main` trên GitHub, Vercel tự build và đưa bản mới lên link công khai. Thay đổi trong Vercel Settings hoặc biến môi trường cần redeploy để có hiệu lực.

## Chạy trên máy (cho lập trình viên)

```bash
npm install
vercel link          # kết nối với project Vercel
vercel env pull .env.local
npm run db:setup     # tạo bảng (chạy một lần)
vercel dev           # http://localhost:3000
npm test             # chạy unit test
npm run build        # kiểm tra TypeScript và build
```

File `.env.local` chứa bí mật và đã được `.gitignore` chặn, không commit lên GitHub.
