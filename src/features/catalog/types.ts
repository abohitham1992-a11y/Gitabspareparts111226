export type Part = {
  id: string;
  part_number: string;
  name: string;
  category: string;
  make: string;
  model: string;
  year: number;
  price: number;
  stock_quantity: number;
  location: string;
  visual_type: string;
};

export type CatalogFilters = {
  search: string;
  make: string;
  model: string;
  year: string;
  category: string;
};
