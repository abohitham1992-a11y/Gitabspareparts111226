import { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Menu, Search, ShoppingCart, SlidersHorizontal, UserRound, Wrench, X } from 'lucide-react';
import { fetchFilterOptions, fetchParts, PAGE_SIZE } from './data/parts';
import type { CatalogFilters, Part } from './types';
import { PartCard } from './components/PartCard';

const initialFilters: CatalogFilters = { search: '', make: '', model: '', year: '', category: '' };

export default function CatalogPage() {
  const [filters, setFilters] = useState<CatalogFilters>(initialFilters);
  const [parts, setParts] = useState<Part[]>([]);
  const [options, setOptions] = useState({ makes: [] as string[], models: [] as string[], years: [] as string[], categories: [] as string[] });
  const [page, setPage] = useState(0);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);

  useEffect(() => {
    fetchFilterOptions().then(setOptions).catch(() => setError('We could not load the catalog filters.')).finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setLoading(true);
    fetchParts(filters, page).then((result) => { setParts(result.parts); setTotal(result.total); setError(''); }).catch(() => setError('We could not load parts right now. Please try again.')).finally(() => setLoading(false));
  }, [filters, page]);

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const activeFilterCount = useMemo(() => Object.values(filters).filter(Boolean).length, [filters]);
  const updateFilter = (key: keyof CatalogFilters, value: string) => { setPage(0); setFilters((current) => ({ ...current, [key]: value })); };
  const resetFilters = () => { setPage(0); setFilters(initialFilters); };

  return <div className="app-shell">
    <header className="site-header"><div className="header-inner"><a className="brand" href="#top"><span className="brand-mark"><Wrench size={20} /></span><span>Part<span>Vault</span></span></a><nav className="main-nav"><a className="active" href="#catalog">Catalog</a><a href="#garage">My Garage</a><a href="#decoder">VIN Decoder</a><a href="#support">Support</a><a href="#blog">Blog</a></nav><div className="header-actions"><button className="header-action"><UserRound size={18} /> Account</button><button className="header-action"><ShoppingCart size={19} /> Cart <span className="cart-count">2</span></button><button className="sell-button">Sell Parts</button></div><button className="mobile-menu" aria-label="Open menu"><Menu size={22} /></button></div></header>
    <main id="top"><section className="hero"><div className="hero-content"><span className="hero-kicker"><span className="pulse-dot" /> The smarter parts catalog</span><h1>Find the right part <em>fast.</em></h1><p>Search 50,000+ parts by vehicle, category, or part number.</p><div className="search-panel"><div className="search-input"><Search size={21} /><input value={filters.search} onChange={(event) => updateFilter('search', event.target.value)} placeholder="Search by part number, SKU, or keyword" /></div><FilterSelect label="Make" value={filters.make} options={options.makes} onChange={(value) => updateFilter('make', value)} /><FilterSelect label="Model" value={filters.model} options={options.models} onChange={(value) => updateFilter('model', value)} /><FilterSelect label="Year" value={filters.year} options={options.years} onChange={(value) => updateFilter('year', value)} /><FilterSelect label="Category" value={filters.category} options={options.categories} onChange={(value) => updateFilter('category', value)} /><button className="search-button" onClick={() => setPage(0)}>Search parts</button></div><button className="mobile-filter-button" onClick={() => setMobileFiltersOpen((open) => !open)}><SlidersHorizontal size={17} /> Filters {activeFilterCount > 0 && <span>{activeFilterCount}</span>}</button>{mobileFiltersOpen && <div className="mobile-filter-drawer"><FilterSelect label="Make" value={filters.make} options={options.makes} onChange={(value) => updateFilter('make', value)} /><FilterSelect label="Model" value={filters.model} options={options.models} onChange={(value) => updateFilter('model', value)} /><FilterSelect label="Year" value={filters.year} options={options.years} onChange={(value) => updateFilter('year', value)} /><FilterSelect label="Category" value={filters.category} options={options.categories} onChange={(value) => updateFilter('category', value)} /></div>}</div></section>
      <section className="catalog-section" id="catalog"><div className="section-heading"><div><p className="eyebrow">Explore the collection</p><h2>Featured parts</h2><p className="section-copy">Everything you need to keep vehicles moving.</p></div><div className="catalog-tools"><span>{total.toLocaleString()} parts</span>{activeFilterCount > 0 && <button onClick={resetFilters}><X size={15} /> Clear filters</button>}</div></div>{error ? <div className="state-panel"><CircleHelp size={26} /><p>{error}</p><button onClick={() => window.location.reload()}>Try again</button></div> : loading ? <div className="loading-grid">{Array.from({ length: 8 }, (_, index) => <div className="skeleton-card" key={index} />)}</div> : parts.length ? <><div className="parts-grid">{parts.map((part) => <PartCard key={part.id} part={part} />)}</div><div className="pagination"><span>Showing {page * PAGE_SIZE + 1}–{Math.min((page + 1) * PAGE_SIZE, total)} of {total}</span><div><button disabled={page === 0} onClick={() => setPage((current) => current - 1)} aria-label="Previous page"><ChevronLeft size={18} /></button><strong>{page + 1} <small>/ {totalPages}</small></strong><button disabled={page >= totalPages - 1} onClick={() => setPage((current) => current + 1)} aria-label="Next page"><ChevronRight size={18} /></button></div></div></> : <div className="state-panel"><Search size={26} /><p>No parts match those filters.</p><button onClick={resetFilters}>Clear search</button></div>}</section>
    </main><footer className="site-footer"><div className="footer-inner"><div className="footer-brand"><a className="brand" href="#top"><span className="brand-mark"><Wrench size={18} /></span><span>Part<span>Vault</span></span></a><p>Parts made simple for every garage.</p></div><div className="footer-links"><a href="#about">About us</a><a href="#suppliers">Suppliers</a><a href="#support">Contact</a><a href="#faq">FAQ</a><a href="#terms">Terms</a><a href="#privacy">Privacy</a></div><div className="footer-help"><CircleHelp size={16} /> Need help? <a href="#support">Talk to support</a></div></div></footer>
  </div>;
}

type FilterSelectProps = { label: string; value: string; options: string[]; onChange: (value: string) => void };
function FilterSelect({ label, value, options, onChange }: FilterSelectProps) { return <label className="filter-select"><span>{label}</span><select value={value} onChange={(event) => onChange(event.target.value)}><option value="">All {label.toLowerCase()}s</option>{options.map((option) => <option key={option} value={option}>{option}</option>)}</select><ChevronDown size={16} /></label>; }
