-- 0002：办理对象与线上线下入口（UI 元数据，不参与匹配判定）
-- 只增列，不改 0001；值为 JSON：{target,mode,community,shanghaiNote,online[],offline[]}
ALTER TABLE program ADD COLUMN handling_json TEXT;
