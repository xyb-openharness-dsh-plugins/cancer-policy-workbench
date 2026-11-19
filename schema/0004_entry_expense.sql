-- 0004：费用记录结构化（entry.data_json），不参与匹配判定；匹配读取时派生
-- 仅 expense 类使用：{total, insurancePay, commercialPay, fundPay, selfPay, hospital, invoiceNo, year}
ALTER TABLE entry ADD COLUMN data_json TEXT;
