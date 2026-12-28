// The shares the desk may trade: 50 of the largest and most traded companies on NSE. Edit freely; nothing here is a price.
const rows = `ADANIENT|Adani Enterprises|Metals and trading
ADANIPORTS|Adani Ports|Transport
APOLLOHOSP|Apollo Hospitals|Healthcare
ASIANPAINT|Asian Paints|Consumer
AXISBANK|Axis Bank|Banks
BAJAJ-AUTO|Bajaj Auto|Vehicles
BAJFINANCE|Bajaj Finance|Finance
BAJAJFINSV|Bajaj Finserv|Finance
BEL|Bharat Electronics|Defence
BHARTIARTL|Bharti Airtel|Telecom
CIPLA|Cipla|Healthcare
COALINDIA|Coal India|Energy
DRREDDY|Dr. Reddy's Laboratories|Healthcare
EICHERMOT|Eicher Motors|Vehicles
ETERNAL|Eternal|Consumer services
GRASIM|Grasim Industries|Materials
HCLTECH|HCL Technologies|IT
HDFCBANK|HDFC Bank|Banks
HDFCLIFE|HDFC Life Insurance|Insurance
HINDALCO|Hindalco Industries|Metals and trading
HINDUNILVR|Hindustan Unilever|Consumer
ICICIBANK|ICICI Bank|Banks
INDIGO|InterGlobe Aviation|Transport
INFY|Infosys|IT
ITC|ITC|Consumer
JIOFIN|Jio Financial Services|Finance
JSWSTEEL|JSW Steel|Metals and trading
KOTAKBANK|Kotak Mahindra Bank|Banks
LT|Larsen & Toubro|Construction
M&M|Mahindra & Mahindra|Vehicles
MARUTI|Maruti Suzuki|Vehicles
MAXHEALTH|Max Healthcare|Healthcare
NESTLEIND|Nestle India|Consumer
NTPC|NTPC|Power
ONGC|ONGC|Energy
POWERGRID|Power Grid Corporation|Power
RELIANCE|Reliance Industries|Energy
SBILIFE|SBI Life Insurance|Insurance
SBIN|State Bank of India|Banks
SHRIRAMFIN|Shriram Finance|Finance
SUNPHARMA|Sun Pharma|Healthcare
TATACONSUM|Tata Consumer Products|Consumer
TATASTEEL|Tata Steel|Metals and trading
TCS|Tata Consultancy Services|IT
TECHM|Tech Mahindra|IT
TITAN|Titan Company|Consumer
TMPV|Tata Motors Passenger Vehicles|Vehicles
TRENT|Trent|Consumer services
ULTRACEMCO|UltraTech Cement|Materials
WIPRO|Wipro|IT`;
export const COMPANIES = Object.fromEntries(rows.split('\n').map((r) => { const [sym, name, sector] = r.split('|'); return [sym, { name, sector }]; }));
