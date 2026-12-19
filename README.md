# Living Café – Hệ thống Quản lý Quán Cà Phê

Ứng dụng web full-stack quản lý một quán cà phê theo phong cách ấm áp (nền kem, nâu espresso, cam caramel; hỗ trợ sáng/tối), tích hợp linh vật cây cà phê phản ánh sức khỏe quán theo thời gian thực qua Socket.IO, game hóa nhiệm vụ nhân viên, gợi ý đồ uống theo 5 tâm trạng, dự báo nhu cầu, truy xuất lô hạt QR và phòng thí nghiệm công thức.

## 1. Công nghệ sử dụng
- **Frontend**: React 19, Vite, TypeScript, Tailwind CSS v4, Recharts, Lucide Icons, `qrcode`.
- **Backend**: Node.js, Express, Socket.IO, Zod (kiểm tra dữ liệu đầu vào), `bcryptjs` (mã hóa mật khẩu có muối).
- **Xác thực & Phân quyền**: Token phiên có thời hạn ký HMAC-SHA256 (`Authorization: Bearer`, giữ trong bộ nhớ JS), kiểm tra vai trò trên mọi REST API và kết nối Socket.IO.
- **Lưu trữ**: Cấu trúc dữ liệu chuẩn hóa 22 bảng (lưu bền vững nguyên tử tại `data/living-cafe-store.json` có rollback transaction) kết hợp tích hợp **Firebase Firestore** cho sao lưu đám mây.

## 2. Biến môi trường (`.env`)
| Biến | Bắt buộc | Mô tả |
|---|---|---|
| `SESSION_SECRET` | Khuyến nghị | Khóa bí mật ký token phiên (tự sinh ngẫu nhiên trong bộ nhớ khi chưa cấu hình). |
| `SEED_OWNER_PASSWORD` | Tùy chọn | Ghi đè mật khẩu mặc định cho tài khoản seed `owner`. |
| `SEED_MANAGER_PASSWORD` | Tùy chọn | Ghi đè mật khẩu mặc định cho `manager`. |
| `SEED_CASHIER_PASSWORD` | Tùy chọn | Ghi đè mật khẩu mặc định cho `cashier`. |
| `SEED_BARISTA_PASSWORD` | Tùy chọn | Ghi đè mật khẩu mặc định cho `barista`. |
| `SEED_CUSTOMER_PASSWORD` | Tùy chọn | Ghi đè mật khẩu mặc định cho `customer`. |

## 3. Tài khoản seed cho 5 vai trò
| Vai trò | Tên đăng nhập | Mật khẩu mặc định | Quyền hạn chính |
|---|---|---|---|
| Chủ quán | `owner` | `owner123` | Toàn quyền xem/cấu hình, tài khoản, nhật ký bảo mật, báo cáo tài chính |
| Quản lý | `manager` | `manager123` | Living Café, menu, kho, nhập hàng, xếp ca, giao nhiệm vụ, báo cáo vận hành (không vào cấu hình) |
| Thu ngân | `cashier` | `cashier123` | Bán hàng POS, sơ đồ bàn, in hóa đơn, nhiệm vụ cá nhân |
| Pha chế | `barista` | `barista123` | Xem đơn chờ, xác nhận hoàn tất món, nhiệm vụ cá nhân |
| Khách hàng | `customer` | `customer123` | Gọi món theo 5 tâm trạng, đánh giá, truy xuất lô hạt QR |

## 4. Cách chạy
```bash
npm install
npm run dev      # Chạy Express + Socket.IO + Vite trên cổng 3000
npm run build    # Đóng gói frontend
npm start        # Chạy server production
```

## 5. Danh sách REST API chính
- **Xác thực**: `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`
- **Living Café**: `GET /api/living-cafe` (owner, manager)
- **Thực đơn & Công thức**: `GET /api/menu`, `POST /api/menu`, `PUT /api/menu/:id`, `DELETE /api/menu/:id`
- **Bàn & Đơn hàng**: `GET /api/tables`, `PATCH /api/tables/:id`, `GET /api/orders`, `POST /api/orders`, `POST /api/orders/:id/complete` *(transaction 5 bước)*, `POST /api/orders/:id/cancel`
- **Kho**: `GET /api/inventory`, `POST /api/inventory/receipts` *(tự ghi khoản chi `import`)*, `POST /api/inventory/:id/audit` *(ghi `audit_logs`)*
- **Nhân viên & Điểm thưởng**: `GET /api/staff/overview`, `POST /api/staff/shifts`, `POST /api/staff/attendance/check`, `POST /api/staff/tasks`, `POST /api/staff/tasks/:id/complete`
- **Thu chi & Báo cáo**: `GET /api/finance/expenses`, `POST /api/finance/expenses`, `GET /api/reports?range=day|week|month`
- **Mở rộng & Công khai**: `GET /api/public/menu`, `GET /api/public/mood`, `POST /api/public/reviews`, `GET /api/public/lots`, `GET /api/public/lots/:lotCode`, `GET /api/forecast`, `POST /api/lots`, `GET /api/experiments`, `POST /api/experiments`, `PATCH /api/experiments/:id`
- **Cấu hình (Chỉ Chủ quán)**: `GET /api/settings`, `PUT /api/settings`, `POST /api/users`, `PATCH /api/users/:id/toggle`

## 6. Kiểm thử hộp đen (GĐ1 → GĐ5)
1. **GĐ1 (Đăng nhập & Phân quyền)**: Nhập sai mật khẩu → HTTP `401`. Đăng nhập `cashier` gọi `/api/settings` hoặc `/api/reports` → HTTP `403`. Menu chỉ hiển thị đúng tab của từng vai trò.
2. **GĐ2 (POS, Pha chế, Kho, 5 bước)**: Tắt bán 1 món ở Thực đơn → POS khóa món đó và báo hết hàng. Tạo đơn ở POS → hiện tức thì ở màn hình Pha chế không cần reload. Bấm **Hoàn tất món** → đơn hoàn tất, trừ kho đúng định lượng, tính giá vốn/lợi nhuận, hiện cảnh báo nếu dưới mức tối thiểu, linh vật cập nhật ngay.
3. **GĐ3 (Nhân sự, Thu chi, Báo cáo)**: Lập phiếu nhập kho → tồn tăng và sổ chi tự thêm dòng "Nhập hàng". Đổi bộ lọc Hôm nay / 7 ngày / 30 ngày → biểu đồ Recharts và KPI đổi tương ứng.
4. **GĐ4 (Living Café, Nhiệm vụ, Tâm trạng)**: Hoàn thành nhiệm vụ đúng ca → cộng điểm, tăng thanh tiến độ cấp và mở huy hiệu. Chọn tâm trạng trên trang khách → lọc đúng món gợi ý; gửi đánh giá → biểu đồ tâm trạng theo giờ và mặt linh vật cập nhật ngay.
5. **GĐ5 (Dự báo, QR, Lab)**: Bật mô phỏng "Nắng nóng" + "Ngày lễ" → số đơn dự kiến và nhân sự gợi ý tăng. Mở `/?lot=CD-2026-01` hoặc bấm **Xem phiếu truy xuất** → hiện nguồn gốc, nông trại, ngày rang.
