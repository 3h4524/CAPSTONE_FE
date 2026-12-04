# Market Radar - Cách tính điểm

Tài liệu này tổng hợp cách backend tính các điểm được hiển thị trên page **Market Radar**.

> Các điểm là proxy dựa trên dữ liệu listing công khai, không phải doanh thu hoặc số lượng đơn hàng thực tế.

## 1. Market Score

Market Score nằm trong khoảng `0-100` và được tạo từ điểm viral của listing:

```text
Market Score = Favorites Score x 55% + Views Score x 45%
```

Favorites và Views được chuẩn hóa theo batch listing hiện tại bằng công thức logarit:

```text
log(1 + giá trị)
```

Sau đó giá trị được đưa về khoảng `0-1` theo min/max của batch.

- Có cả Favorites và Views: dùng trọng số `55% / 45%`.
- Thiếu một chỉ số: trọng số được phân bổ lại cho chỉ số còn lại.
- Nếu tất cả listing có cùng một giá trị: chỉ số đó được xem là `100`.

## 2. Seller Fit Score

```text
Seller Fit Score = Category Fit x 40%
                 + Keyword Fit x 35%
                 + Price Fit x 25%
```

### Category Fit

| Trường hợp | Điểm |
|---|---:|
| Category trùng category ưu tiên hoặc category sản phẩm | 100 |
| Không có category | 50 |
| Category không trùng nhưng không bị loại | 35 |
| Category nằm trong danh sách loại trừ | 0 |

### Keyword Fit

Keyword của seller được tìm trong niche/title của opportunity. Tối đa 3 keyword khớp được tính đủ điểm:

```text
Keyword Fit = số keyword khớp / min(3, tổng keyword seller) x 100
```

### Price Fit

| Trường hợp | Điểm |
|---|---:|
| Giá nằm trong khoảng seller chọn | 100 |
| Giá nằm ngoài khoảng seller chọn | 0 |
| Không có dữ liệu giá hoặc chưa đặt khoảng giá | 50 |

## 3. Evidence-adjusted Market Score

Market Score được điều chỉnh theo chất lượng bằng chứng và độ mới của dữ liệu:

```text
Adjusted Market Score = Market Score
                      x Evidence Multiplier
                      x Freshness Multiplier
```

### Evidence

- Dưới `5` listing hoặc dưới `2` thời điểm quan sát: dữ liệu chưa đủ.
- Dưới `20` listing hoặc dưới `3` thời điểm: dữ liệu giai đoạn đầu.
- Từ `20` listing và `3` thời điểm trở lên: dữ liệu được hỗ trợ.

Khi có cả dữ liệu thật và dữ liệu synthetic:

```text
Provenance Multiplier = (Real Evidence + Synthetic Evidence x 0.3)
                        / Total Evidence
```

### Freshness

| Tuổi dữ liệu | Multiplier |
|---|---:|
| 0-7 ngày | 1.00 |
| 8-30 ngày | 0.90 |
| Trên 30 ngày | 0.75 |

## 4. Final Score / Fit Score

Đây là điểm phù hợp chính được hiển thị trên Market Radar:

```text
Final Score = Adjusted Market Score x 60%
            + Seller Fit Score x 40%
```

Ví dụ:

```text
Market Score = 80
Evidence Multiplier = 0.85
Freshness Multiplier = 1.00
Seller Fit Score = 75

Adjusted Market Score = 80 x 0.85 x 1.00 = 68
Final Score = 68 x 0.60 + 75 x 0.40 = 70.8 ≈ 71
```

UI làm tròn điểm bằng số nguyên khi hiển thị.

## 5. Điều kiện được xếp hạng

Một opportunity được xem là đạt điều kiện hiển thị trong danh sách ranked khi:

```text
Seller Fit Score >= 60
và
Final Score >= 65
```

## 6. Các chỉ số phụ

### Engagement Rate

```text
Engagement Rate = Tổng Favorites / Tổng Views x 100
```

Chỉ tính các listing có Views lớn hơn `0`.

### Demand Proxy

Dựa trên median favorites trong 30 ngày:

| Median favorites / 30 ngày | Demand |
|---:|---|
| `>= 1` | High |
| `>= 0.25` | Medium |
| `< 0.25` | Low |

Nếu mẫu dữ liệu quá ít hoặc không có median thì là `Insufficient`.

### Competition

Competition dựa trên percentile số active listings so với các query đang theo dõi:

| Percentile | Competition |
|---:|---|
| `<= 33.3` | Low |
| `<= 66.7` | Medium |
| `> 66.7` | High |

### Trend

- Thay đổi lớn hơn `5%`: tăng.
- Thay đổi nhỏ hơn `-5%`: giảm.
- Trong khoảng đó: ổn định.

Trend listing supply được tính bằng cách so sánh trung bình nửa đầu và nửa sau của các ngày quan sát.

## 7. Keyword Score trong phần Niche Insights

Khi có market trend:

```text
Keyword Score = Market Trend x 40%
              + Demand x 25%
              + Competition x 20%
              + Trend x 10%
              + Evidence x 5%
```

Khi không có market trend:

```text
Keyword Score = Demand x 35%
              + Competition x 25%
              + Trend x 25%
              + Evidence x 15%
```

Điểm quy đổi cho các nhãn:

| Nhãn | Điểm |
|---|---:|
| Demand: High / Medium / Low / Insufficient | 90 / 65 / 30 / 15 |
| Competition: Low / Medium / High / Unknown | 90 / 60 / 25 / 15 |
| Trend: Growing/Up, Stable/Flat, Reducing/Down, Unknown | 90 / 60 / 20 / 50 |
| Evidence: High / Medium / Low / Unknown | 90 / 65 / 35 / 15 |

## 8. File code tham chiếu

- Backend: `Application/Features/Commerce/ViralListingScorer.cs`
- Backend: `Application/Features/Commerce/SellerOpportunityScorer.cs`
- Backend: `Application/Features/Commerce/MarketOpportunityInsightCalculator.cs`
- Backend: `Application/Features/Commerce/SellerMarketInsightCalculator.cs`
- Frontend UI: `src/components/opportunities/opportunity-radar-page.tsx`
