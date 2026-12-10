import type { PurchaseOrderInsert, PurchaseStatus } from './data/purchaseOrders';

export type PurchaseOrderFormValues = {
  indent_number: string;
  sp_number: string;
  material_number: string;
  vendor: string;
  required_parts_description: string;
  quantity: string;
  request_date: string;
  expected_arrival_date: string;
  status: PurchaseStatus;
};

export const emptyPurchaseOrderForm: PurchaseOrderFormValues = {
  indent_number: '',
  sp_number: '',
  material_number: '',
  vendor: '',
  required_parts_description: '',
  quantity: '1',
  request_date: new Date().toISOString().slice(0, 10),
  expected_arrival_date: '',
  status: 'waiting_rfq',
};

export type PurchaseOrderFormErrors = Partial<Record<keyof PurchaseOrderFormValues, string>>;

export function validatePurchaseOrderForm(values: PurchaseOrderFormValues, messages: { required: string; invalidQuantity: string; invalidDate: string }): PurchaseOrderFormErrors {
  const errors: PurchaseOrderFormErrors = {};
  if (!values.indent_number.trim()) errors.indent_number = messages.required;
  if (!values.sp_number.trim()) errors.sp_number = messages.required;
  if (!values.request_date.trim()) errors.request_date = messages.required;
  const quantity = Number(values.quantity);
  if (!values.quantity.trim() || Number.isNaN(quantity) || !Number.isInteger(quantity) || quantity <= 0) errors.quantity = messages.invalidQuantity;
  if (values.expected_arrival_date.trim() && values.request_date.trim() && values.expected_arrival_date < values.request_date) errors.expected_arrival_date = messages.invalidDate;
  return errors;
}

export function toPurchaseOrderInsert(values: PurchaseOrderFormValues): PurchaseOrderInsert {
  const nullIfEmpty = (value: string) => value.trim() || null;
  return {
    indent_number: values.indent_number.trim(),
    sp_number: values.sp_number.trim(),
    material_number: nullIfEmpty(values.material_number),
    vendor: nullIfEmpty(values.vendor),
    required_parts_description: nullIfEmpty(values.required_parts_description),
    quantity: Number(values.quantity),
    request_date: values.request_date,
    expected_arrival_date: values.expected_arrival_date.trim() ? values.expected_arrival_date : null,
    status: values.status,
  };
}
