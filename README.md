# n8n-nodes-carsxe

[![npm version](https://img.shields.io/npm/v/n8n-nodes-carsxe.svg)](https://www.npmjs.com/package/n8n-nodes-carsxe)
[![npm downloads](https://img.shields.io/npm/dm/n8n-nodes-carsxe.svg)](https://www.npmjs.com/package/n8n-nodes-carsxe)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**Comprehensive vehicle data integration for [n8n](https://n8n.io)** - VIN decoding, license plate lookup, vehicle history, market values, and more using [CarsXE](https://carsxe.com).

🌐 **Website:** [https://carsxe.com](https://carsxe.com)  
📄 **Docs:** [https://docs.carsxe.com](https://docs.carsxe.com)

### Products

- [Vehicle History](https://carsxe.com/vehicle-history)
- [Vehicle Plate Decoder](https://carsxe.com/vehicle-plate-decoder)
- [Vehicle Specifications](https://carsxe.com/vehicle-specifications)
- [International VIN Decoder](https://carsxe.com/international-vin-decoder)
- [Vehicle Images](https://carsxe.com/vehicle-images)
- [Vehicle Recalls](https://carsxe.com/vehicle-recalls)
- [Vehicle Market Value](https://carsxe.com/vehicle-market-value)

---

## 🚗 Features

- **VIN Decoding** - Decode US & International VINs with full specifications ([Vehicle Specifications](https://carsxe.com/vehicle-specifications), [International VIN Decoder](https://carsxe.com/international-vin-decoder))
- **License Plate Lookup** - Multi-country plate decoder (US, CA, AU, UK, PK) ([Vehicle Plate Decoder](https://carsxe.com/vehicle-plate-decoder))
- **Vehicle History** - Ownership records and accident history ([Vehicle History](https://carsxe.com/vehicle-history))
- **Market Values** - Real-time vehicle valuations with optional state, mileage, and condition adjustments ([Vehicle Market Value](https://carsxe.com/vehicle-market-value))
- **Safety Recalls** - Check manufacturer recalls by VIN or year/make/model ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Recalls Batch** - Submit, poll, and download bulk VIN recall checks ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Recall Campaigns** - Look up manufacturer campaign codes, one at a time or in bulk ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Total Cost of Ownership** - Project depreciation, energy, insurance, maintenance, and registration costs
- **Collateral Score** - Score collateral risk for lenders, for one vehicle or a batch
- **Vehicle Dimensions** - Measurements, parking category, and weight class by VIN, plate, YMMT, or plate photo
- **YMM Options** - Populate year, make, model, and variant dropdowns
- **Vehicle Images** - Fetch professional vehicle photos ([Vehicle Images](https://carsxe.com/vehicle-images))
- **OBD Codes** - Decode diagnostic trouble codes
- **OCR Recognition** - Extract VINs and plates from images

---

## 📦 Installation

### Via Community Nodes (Recommended)

1. Go to **Settings** → **Community Nodes**
2. Click **Install a community node**
3. Enter: `n8n-nodes-carsxe`
4. Click **Install**

### Via npm

```bash
# Global installation
npm install -g n8n-nodes-carsxe

# Local installation
npm install n8n-nodes-carsxe

# Restart n8n
n8n start
```

### Via Docker

```bash
docker run -d \
  --name n8n \
  -p 5678:5678 \
  -e N8N_COMMUNITY_PACKAGES=n8n-nodes-carsxe \
  -v n8n_data:/home/node/.n8n \
  n8nio/n8n
```

---

## 🔑 Credentials

1. Get your API key from [CarsXE.com](https://www.carsxe.com/signup)
2. In n8n: **Credentials** → **New** → **CarsXE API**
3. Paste your API key and save

---

## 🎯 Operations

### VIN Operations

- **Decode VIN** - Full vehicle specifications ([Vehicle Specifications](https://carsxe.com/vehicle-specifications))
- **Decode International VIN** - Worldwide VIN support ([International VIN Decoder](https://carsxe.com/international-vin-decoder))
- **Get History Report** - Ownership & accident history ([Vehicle History](https://carsxe.com/vehicle-history))
- **Get Market Value** - Current market valuation (optional: state, mileage, condition) ([Vehicle Market Value](https://carsxe.com/vehicle-market-value))
- **Get Safety Recalls** - Manufacturer recalls ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Get Total Cost of Ownership** - Projected costs by VIN, ZIP code, and annual miles (optional: years). 25 credits. Available on request
- **Get Collateral Score** - Collateral risk by VIN, mileage, and ZIP code (optional: loan term). Billed in usage units. Available on request

### License Plate Operations

- **Decode License Plate** - Vehicle info from plate ([Vehicle Plate Decoder](https://carsxe.com/vehicle-plate-decoder))
- **Recognize Plate From Image** - OCR plate extraction ([Vehicle Plate Decoder](https://carsxe.com/vehicle-plate-decoder))

### Vehicle Data Operations

- **Get Images** - Professional vehicle photos ([Vehicle Images](https://carsxe.com/vehicle-images))
- **Query by Year/Make/Model** - Search by attributes
- **Get Safety Recalls by Year/Make/Model** - Recalls without a VIN ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Get YMM Options** - Years, makes, models, trims, or variants
- **Get Vehicle Dimensions** - Look up by VIN (2 credits), US plate and state (7 credits), or year, make, model, and trim
- **Classify Vehicle From Image** - Dimensions from a photo of one US license plate. 9 credits

### Recalls Batch Operations

- **Submit Batch** - Queue up to 10,000 VINs (JSON, CSV, or CSV URL) ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Get Status** - Poll batch progress by `batchId` ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Get Results** - Fetch completed results as JSON ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))
- **Download Results** - Download completed results as CSV ([Vehicle Recalls](https://carsxe.com/vehicle-recalls))

### Recalls Campaign Operations

- **Get Campaign** - The recall behind a make and campaign code. 5 credits
- **Get Campaigns in Bulk** - 1 to 100 codes for one make. 5 credits per matched code. Codes without a match and duplicates are free

### Collateral Score Batch Operations

- **Submit Batch** - Queue up to 500 vehicles as a JSON array (optional: webhook URL). Billed in usage units. Available on request
- **Get Status** - Poll batch progress by `batch_id`. Includes the results once the batch is completed

### Diagnostic Operations

- **Decode OBD Code** - Interpret diagnostic codes
- **Extract VIN From Image** - OCR VIN extraction

---

## 📖 Quick Examples

### Example 1: Decode VIN

```javascript
// Configuration
Resource: VIN
Operation: Decode VIN
VIN: WBAFR7C57CC811956

// Response
{
  "success": true,
  "vin": "WBAFR7C57CC811956",
  "year": "2012",
  "make": "BMW",
  "model": "7 Series",
  "trim": "750i",
  "engine": "4.4L V8 Turbocharged"
}
```

### Example 2: License Plate Lookup

```javascript
// Configuration
Resource: License Plate
Operation: Decode License Plate
Plate: 7XER187
Country: US
State: CA (in Additional Options)

// Response
{
  "success": true,
  "plate": "7XER187",
  "state": "CA",
  "make": "BMW",
  "model": "750Li"
}
```

### Example 3: Get Vehicle Images

```javascript
// Configuration
Resource: Vehicle Data
Operation: Get Images
Make: BMW
Model: X5
Year: 2019 (in Additional Options)

// Response
{
  "success": true,
  "images": [
    {
      "angle": "front",
      "url": "https://cdn.carsxe.com/..."
    }
  ]
}
```

### Example 4: Score a Batch of Vehicles

```javascript
// Configuration
Resource: Collateral Score Batch
Operation: Submit Batch
Vehicles: [{ "vin": "3TMKB5FNXRM012539", "mileage": 42000, "zip": "20878", "loan_term_months": 48 }]

// Response
{
  "success": true,
  "batch_id": "8k2Yw1QeR4tTnVb7XcZa",
  "status": "processing",
  "total": 1
}
```

---

## 🔄 Common Workflows

**[VIN Decoder API](https://carsxe.com/vehicle-specifications)**

```
[Webhook] → [CarsXE: Decode VIN] → [HTTP Response]
```

**[License Plate Scanner](https://carsxe.com/vehicle-plate-decoder)**

```
[Webhook] → [CarsXE: Recognize Plate] → [Database]
```

**[Daily Recall Checker](https://carsxe.com/vehicle-recalls)**

```
[Schedule] → [CarsXE: Get Recalls] → [Email/Slack]
```

---

## 🐛 Troubleshooting

**Error: "Request failed with status code 401"**

- Check your API key in Credentials
- Get a new key from [CarsXE Dashboard](https://www.carsxe.com/dashboard)

**Error: "Invalid VIN format"**

- VIN must be exactly 17 characters
- Example: `WBAFR7C57CC811956`

**Node not appearing after installation**

- Refresh your browser
- Clear cache: `rm -rf ~/.n8n/cache`
- Restart n8n

---

## 📊 Response Format

### Success

```json
{
	"success": true
	// ... operation data
}
```

### Error

```json
{
	"success": false,
	"statusCode": 401,
	"error": "Invalid API key",
	"error_description": "Please check your credentials"
}
```

---

## 📄 License

MIT License - Copyright (c) 2025 CarsXE

