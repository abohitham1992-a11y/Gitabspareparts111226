import { createClient } from 'npm:@supabase/supabase-js@2';

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Info, Apikey",
};

type ChatMessage = { role: 'user' | 'assistant'; content: string };

type PartRow = {
  part_name_en: string;
  description_ar: string | null;
  sap_material_number: string;
  part_number: string;
  quantity: number;
  minimum_stock: number;
  criticality: string;
  bin_location: string;
  warehouse: string | null;
  manufacturer: string | null;
  unit_price_usd: string | number | null;
};

type PurchaseOrderRow = {
  indent_number: string;
  sp_number: string;
  material_number: string;
  vendor: string;
  quantity: number;
  request_date: string;
  expected_arrival_date: string | null;
  status: string;
};

function summarizeInventory(parts: PartRow[]): string {
  const lowStock = parts.filter((p) => p.quantity <= p.minimum_stock);
  const critical = parts.filter((p) => p.criticality === 'critical' || p.criticality === 'high');
  const totalValue = parts.reduce((sum, p) => sum + Number(p.unit_price_usd ?? 0) * p.quantity, 0);
  const lines: string[] = [
    `TOTAL_PARTS: ${parts.length}`,
    `TOTAL_INVENTORY_VALUE_USD: ${totalValue.toFixed(2)}`,
    `LOW_STOCK_COUNT: ${lowStock.length}`,
    `LOW_STOCK_PARTS: ${lowStock.slice(0, 30).map((p) => `${p.part_name_en} (SAP ${p.sap_material_number}, qty ${p.quantity}, min ${p.minimum_stock}, location ${p.bin_location})`).join('; ') || 'none'}`,
    `CRITICAL_HIGH_PARTS: ${critical.slice(0, 30).map((p) => `${p.part_name_en} (SAP ${p.sap_material_number}, qty ${p.quantity}, ${p.criticality})`).join('; ') || 'none'}`,
    'ALL_PARTS:',
    ...parts.slice(0, 200).map((p) => `- ${p.part_name_en} | AR: ${p.description_ar ?? '-'} | SAP ${p.sap_material_number} | PN ${p.part_number} | qty ${p.quantity} | min ${p.minimum_stock} | ${p.criticality} | ${p.bin_location}${p.warehouse ? ` | WH ${p.warehouse}` : ''} | ${p.manufacturer ?? '-'}`),
  ];
  return lines.join('\n');
}

function summarizePurchases(orders: PurchaseOrderRow[]): string {
  if (orders.length === 0) return 'PURCHASE_ORDERS: none';
  return ['PURCHASE_ORDERS:', ...orders.map((o) => `- indent ${o.indent_number} | SP ${o.sp_number} | material ${o.material_number} | vendor ${o.vendor} | qty ${o.quantity} | requested ${o.request_date} | ETA ${o.expected_arrival_date ?? '-'} | status ${o.status}`)].join('\n');
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 200, headers: corsHeaders });

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    const supabase = createClient(
      Deno.env.get('SUPABASE_URL') ?? '',
      Deno.env.get('SUPABASE_ANON_KEY') ?? '',
      { global: { headers: { Authorization: authHeader } } },
    );

    const { data: claims } = await supabase.auth.getClaims(authHeader.replace('Bearer ', ''));
    if (!claims?.claims.sub) {
      return new Response(JSON.stringify({ error: 'unauthorized' }), { status: 401, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const { messages } = await req.json() as { messages: ChatMessage[] };
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: 'bad-request' }), { status: 400, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const [partsResult, ordersResult] = await Promise.all([
      supabase.from('spare_parts').select('part_name_en,description_ar,sap_material_number,part_number,quantity,minimum_stock,criticality,bin_location,warehouse,manufacturer,unit_price_usd').order('part_name_en', { ascending: true }).limit(500),
      supabase.from('purchase_orders').select('indent_number,sp_number,material_number,vendor,quantity,request_date,expected_arrival_date,status').order('request_date', { ascending: false }).limit(100),
    ]);
    if (partsResult.error) throw partsResult.error;
    if (ordersResult.error) throw ordersResult.error;

    const context = `${summarizeInventory((partsResult.data ?? []) as PartRow[])}\n\n${summarizePurchases((ordersResult.data ?? []) as PurchaseOrderRow[])}`;
    const language = messages.some((m) => /[\u0600-\u06FF]/.test(m.content)) ? 'ar' : 'en';

    const systemPrompt = language === 'ar'
      ? `أنت مساعد ذكي لإدارة قطع الغيار في نظام PartVault. أجب بالعربية فقط وباختصار ووضوح.\nاعتمد حصراً على بيانات الجرد التالية ولا تخترع معلومات:\n\n${context}\n\nإذا لم تكن المعلومة موجودة في البيانات، قل ذلك بصراحة.`
      : `You are the PartVault spare-parts inventory assistant. Answer in English, concisely and clearly.\nBase your answers strictly on the inventory data below and never invent information:\n\n${context}\n\nIf the information is not in the data, say so honestly.`;

    const openaiKey = Deno.env.get('OPENAI_API_KEY');
    if (!openaiKey) {
      return new Response(JSON.stringify({ error: 'missing-key' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const openaiResponse = await fetch('https://api.openai.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Authorization': `Bearer ${openaiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: 'gpt-4o-mini',
        messages: [{ role: 'system', content: systemPrompt }, ...messages.slice(-10)],
        max_completion_tokens: 600,
        temperature: 0.3,
      }),
    });

    if (!openaiResponse.ok) {
      return new Response(JSON.stringify({ error: `openai-${openaiResponse.status}` }), { status: 502, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
    }

    const completion = await openaiResponse.json();
    const reply: string = completion?.choices?.[0]?.message?.content ?? '';
    if (!reply) throw new Error('empty-reply');

    return new Response(JSON.stringify({ reply }), { headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  } catch (err) {
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : 'unknown' }), { status: 500, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });
  }
});
