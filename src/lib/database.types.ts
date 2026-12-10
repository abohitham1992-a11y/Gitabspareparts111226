export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[];

type Timestamps = { created_at: string; updated_at: string };
type Table<Row, Insert = Partial<Row>, Update = Partial<Row>> = { Row: Row; Insert: Insert; Update: Update; Relationships: [] };

export type Database = {
  public: {
    Tables: {
      parts: Table<{
        id: string; part_number: string; name: string; category: string; make: string; model: string; year: number; price: number; stock_quantity: number; location: string; visual_type: string; created_at: string; updated_at: string;
      }>;
      users: Table<{
        id: string; email: string; full_name_en: string; full_name_ar: string | null; phone: string | null; role: 'admin' | 'supervisor' | 'inventory_manager' | 'purchasing' | 'viewer'; is_active: boolean; created_at: string; updated_at: string;
      }>;
      manufacturers: Table<{
        id: string; code: string; name: string; country: string | null; created_at: string; updated_at: string;
      }>;
      locations: Table<{
        id: string; warehouse: string; rack: string; shelf: string; bin_location: string; description: string | null; created_at: string; updated_at: string;
      }>;
      spare_parts: Table<{
        id: string; sap_material_number: string; part_number: string; part_name_en: string; description_ar: string | null; manufacturer: string | null; quantity: number; minimum_stock: number; criticality: 'low' | 'normal' | 'high' | 'critical'; warehouse: string | null; rack: string | null; shelf: string | null; bin_location: string; unit_price_usd: number; unit_price_yer: number; image_url: string | null; machine_code: string | null; equipment_number: string | null; three_year_average_consumption: number; created_at: string; updated_at: string;
      }>;
      purchase_requests: Table<{
        id: string; request_number: string; spare_part_id: string; requested_by: string; approved_by: string | null; requested_quantity: number; required_by: string | null; status: 'draft' | 'submitted' | 'approved' | 'ordered' | 'received' | 'rejected' | 'cancelled'; justification: string | null; created_at: string; updated_at: string;
      }>;
      notifications: Table<{
        id: string; user_id: string; purchase_request_id: string | null; title_en: string; title_ar: string | null; message_en: string; message_ar: string | null; notification_type: 'info' | 'warning' | 'critical' | 'success'; is_read: boolean; created_at: string;
      }>;
      purchase_orders: Table<{
        id: string; indent_number: string; sp_number: string; material_number: string | null; vendor: string | null; required_parts_description: string | null; quantity: number; request_date: string; expected_arrival_date: string | null; status: 'waiting_rfq' | 'quotation_received' | 'approved' | 'ordered' | 'shipped' | 'received'; created_at: string; updated_at: string;
      }>;
      sap_integration_config: Table<{
        id: string; sap_url: string; client_id: string; secret_key: string; service_name: string; sync_material_master: boolean; sync_inventory_quantity: boolean; sync_storage_locations: boolean; sync_purchase_orders: boolean; auto_sync_enabled: boolean; sync_frequency: 'hourly' | 'daily'; function_url: string | null; last_sync_at: string | null; last_sync_status: 'succeeded' | 'failed' | null; created_at: string; updated_at: string;
      }>;
      sap_sync_logs: Table<{
        id: string; trigger: 'manual' | 'scheduled'; status: 'running' | 'succeeded' | 'failed'; scope: Json; started_at: string; completed_at: string | null; records_received: number; records_created: number; records_updated: number; message: string | null; error_message: string | null;
      }>;
      activity_log: Table<{
        id: string; entity_type: 'spare_part' | 'purchase_order' | 'auth'; action: 'create' | 'update' | 'delete' | 'login' | 'logout'; entity_id: string | null; entity_label: string | null; detail_en: string | null; detail_ar: string | null; created_at: string;
      }>;
    };
    Views: {
      v_inventory_summary: Table<{
        total_parts: number; low_stock_parts: number; critical_parts: number; inventory_value_usd: number; new_parts_30d: number;
      }>;
      v_stock_by_criticality: Table<{
        criticality: 'low' | 'normal' | 'high' | 'critical'; total_quantity: number; parts_count: number;
      }>;
      v_inventory_value_by_manufacturer: Table<{
        manufacturer: string; inventory_value_usd: number; parts_count: number;
      }>;
      v_monthly_consumption: Table<{
        month: string; requested_quantity: number;
      }>;
    };
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};

export type TimestampFields = Timestamps;
