/*
# Seed sample spare parts

1. Purpose
   - The user explicitly requested demo spare parts so the parts table,
     Smart Search, and Dashboard show data instead of empty states.
   - This migration is IDEMPOTENT: rows are matched on their unique
     sap_material_number, so re-running updates instead of duplicating.

2. Data
   - 12 realistic electrical spare parts (motors, breakers, sensors, PLCs,
     contactors, cables, etc.) with Arabic descriptions, manufacturers,
     quantities, minimum stock, dual USD/YER prices, criticality levels,
     unified storage-location strings, and equipment details.
   - 4 manufacturers are referenced by code; the insert upserts them first
     to keep the manufacturer FK valid on a fresh database rebuild.

3. Security
   - No policy or grant changes. RLS untouched.

4. Notes
   - These are sample rows only, added at the user's explicit request.
   - YER prices are stored as numeric strings to preserve precision.
*/

INSERT INTO public.manufacturers (code, name, country) VALUES
  ('ABB', 'ABB Group', 'Switzerland'),
  ('SIEMENS', 'Siemens AG', 'Germany'),
  ('SCHNEIDER', 'Schneider Electric', 'France'),
  ('MITSUBISHI', 'Mitsubishi Electric', 'Japan')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.spare_parts (
  sap_material_number, part_number, part_name_en, description_ar, manufacturer,
  quantity, minimum_stock, criticality, warehouse, rack, shelf, bin_location,
  unit_price_usd, unit_price_yer, machine_code, equipment_number, three_year_average_consumption
) VALUES
  ('100001', 'MTR-3PH-75KW', 'Three-Phase Induction Motor 75KW', 'محرك كهربائي ثلاثي الأطوار بقوة 75 كيلووات للتطبيقات الصناعية الثقيلة', 'SIEMENS', 4, 2, 'critical', 'WH1', 'A', '01', 'WH1 / A / 01 / BIN-101', 2450.00, 612500, 'MC-CONV-01', 'EQ-88210', 6.5),
  ('100002', 'BRK-MCCB-250A', 'Molded Case Circuit Breaker 250A', 'قاطع دائرة مصبوب بقدرة 250 أمبير للحماية من الأحمال الزائدة والقصر', 'ABB', 9, 4, 'high', 'WH1', 'B', '03', 'WH1 / B / 03 / BIN-118', 410.50, 102625, 'MC-PNL-04', 'EQ-71455', 12.0),
  ('100003', 'PLC-CPU-S315', 'PLC CPU Module S7-315', 'وحدة معالجة مركزية لأنظمة التحكم المبرمجة سيمينز', 'SIEMENS', 6, 3, 'critical', 'WH2', 'C', '02', 'WH2 / C / 02 / BIN-207', 1180.00, 295000, 'MC-CTRL-02', 'EQ-50331', 4.0),
  ('100004', 'CTR-AC-95A', 'AC Contactor 95A 3-Pole', 'كونتاكتور تيار متردد ثلاثي الأقطاب بقدرة 95 أمبير', 'SCHNEIDER', 22, 8, 'normal', 'WH1', 'A', '07', 'WH1 / A / 07 / BIN-133', 96.75, 24188, NULL, 'EQ-61002', 25.5),
  ('100005', 'SNS-PROX-M18', 'Inductive Proximity Sensor M18', 'حساس تقارب حثّي قطر 18 ملم لكشف المعادن', 'MITSUBISHI', 35, 12, 'normal', 'WH2', 'D', '05', 'WH2 / D / 05 / BIN-224', 34.20, 8550, 'MC-LINE-07', NULL, 40.0),
  ('100006', 'VFD-22KW', 'Variable Frequency Drive 22KW', 'محوّل تردد لتغيير سرعة المحركات بقوة 22 كيلووات', 'ABB', 3, 3, 'high', 'WH2', 'C', '09', 'WH2 / C / 09 / BIN-231', 1560.00, 390000, 'MC-PUMP-03', 'EQ-41290', 9.0),
  ('100007', 'CBL-4C-16MM', 'Flexible Power Cable 4-Core 16mm', 'كابل قدرة مرن رباعي القلب مقطع 16 ملم² للتغذية الصناعية', 'SCHNEIDER', 240, 100, 'low', 'WH1', 'E', '01', 'WH1 / E / 01 / DRUM-08', 7.85, 1963, NULL, NULL, 320.0),
  ('100008', 'TRF-25KVA', 'Distribution Transformer 25KVA', 'محول توزيع بقدرة 25 كيلو فولت أمبير 11 كيلو فولت / 400 فولت', 'SIEMENS', 2, 2, 'critical', 'WH3', 'F', '01', 'WH3 / F / 01 / PAD-02', 3200.00, 800000, 'MC-SUB-01', 'EQ-90118', 2.0),
  ('100009', 'RLY-24VDC-8P', 'Control Relay 24VDC 8-Pin', 'مرحّل تحكم بجهد 24 فولت مستمر بثمانية أطراف', 'MITSUBISHI', 48, 15, 'normal', 'WH1', 'B', '12', 'WH1 / B / 12 / BIN-142', 18.60, 4650, 'MC-CTRL-02', NULL, 60.0),
  ('100010', 'SFT-SWH-48P', 'Industrial Ethernet Switch 48-Port', 'مُبدل شبكة صناعي إيثرنت بأربعة وأربعين منفذاً للتحكم الصناعي', 'MITSUBISHI', 5, 2, 'normal', 'WH2', 'C', '04', 'WH2 / C / 04 / BIN-219', 640.00, 160000, 'MC-NET-01', 'EQ-33777', 3.5),
  ('100011', 'BRK-RCBO-63A', 'RCBO Breaker 63A 30mA', 'قاطع دارة مع حماية تيار التسرب 63 أمبير بحساسية 30 مللي أمبير', 'SCHNEIDER', 14, 6, 'high', 'WH1', 'B', '08', 'WH1 / B / 08 / BIN-127', 88.40, 22100, 'MC-PNL-04', NULL, 18.0),
  ('100012', 'ENC-1024-INC', 'Incremental Encoder 1024 PPR', 'مشفّر دوار تدريجي بدقة 1024 نبضة لكل دورة لقياس السرعة والموضع', 'ABB', 8, 4, 'normal', 'WH2', 'D', '03', 'WH2 / D / 03 / BIN-229', 145.30, 36325, 'MC-LINE-07', 'EQ-58104', 10.0)
ON CONFLICT (sap_material_number) DO UPDATE SET
  part_number = EXCLUDED.part_number,
  part_name_en = EXCLUDED.part_name_en,
  description_ar = EXCLUDED.description_ar,
  manufacturer = EXCLUDED.manufacturer,
  quantity = EXCLUDED.quantity,
  minimum_stock = EXCLUDED.minimum_stock,
  criticality = EXCLUDED.criticality,
  warehouse = EXCLUDED.warehouse,
  rack = EXCLUDED.rack,
  shelf = EXCLUDED.shelf,
  bin_location = EXCLUDED.bin_location,
  unit_price_usd = EXCLUDED.unit_price_usd,
  unit_price_yer = EXCLUDED.unit_price_yer,
  machine_code = EXCLUDED.machine_code,
  equipment_number = EXCLUDED.equipment_number,
  three_year_average_consumption = EXCLUDED.three_year_average_consumption,
  updated_at = now();