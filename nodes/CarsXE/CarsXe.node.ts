import {
	IExecuteFunctions,
	INodeExecutionData,
	INodeType,
	INodeTypeDescription,
	IDataObject,
	JsonObject,
	NodeApiError,
	NodeConnectionTypes,
	NodeOperationError,
	IHttpRequestOptions,
	GenericValue,
} from 'n8n-workflow';
import { watchlistGate, watchlistProperties } from './watchlist';

// Accepts one value per line, comma-separated values, or an array from an expression
const parseList = (value: unknown): string[] =>
	(Array.isArray(value) ? value : String(value ?? '').split(/[\n,]+/))
		.map((entry) => String(entry).trim())
		.filter((entry) => entry.length > 0);

// Expressions often give numbers as text, which the API does not accept in a JSON body.
// Other text stays as it is: NaN would be sent as null.
const parseNumber = (value: unknown): unknown =>
	typeof value === 'string' && value.trim() && !Number.isNaN(Number(value)) ? Number(value) : value;

// Leaves anything that is not an object as it is, so the API can name the bad vehicle by its index
const normalizeVehicle = (vehicle: unknown): unknown => {
	if (!vehicle || typeof vehicle !== 'object' || Array.isArray(vehicle)) return vehicle;
	const result = { ...vehicle } as IDataObject;
	for (const field of ['mileage', 'loan_term_months']) {
		if (field in result) result[field] = parseNumber(result[field]) as number;
	}
	if (typeof result.zip === 'number') result.zip = String(result.zip);
	return result;
};

// JSON fields give text when typed in, and the value itself from an expression
const parseJsonField = (value: unknown): unknown => {
	if (typeof value !== 'string') return value;
	try {
		return JSON.parse(value);
	} catch {
		return undefined;
	}
};

export class CarsXe implements INodeType {
	description: INodeTypeDescription = {
		displayName: 'CarsXE',
		name: 'carsXe',
		icon: {
			light: 'file:carsxeLogo.svg',
			dark: 'file:carsxeLogo.dark.svg',
		},
		group: ['transform'],
		version: 1,
		subtitle: '={{$parameter["resource"] + ": " + $parameter["operation"]}}',
		description: 'Interact with CarsXE API for vehicle data',
		defaults: {
			name: 'CarsXE',
		},
		inputs: [NodeConnectionTypes.Main],
		outputs: [NodeConnectionTypes.Main],
		usableAsTool: true,
		credentials: [
			{
				name: 'carsXEApi',
				required: true,
			},
		],
		properties: [
			// ===== RESOURCE SELECTOR =====
			{
				displayName: 'Resource',
				name: 'resource',
				type: 'options',
				noDataExpression: true,
				options: [
					{
						name: 'Collateral Score Batch',
						value: 'collateralBatch',
					},
					{
						name: 'Diagnostic',
						value: 'diagnostic',
					},
					{
						name: 'License Plate',
						value: 'plate',
					},
					{
						name: 'Recalls Batch',
						value: 'recallsBatch',
					},
					{
						name: 'Recalls Campaign',
						value: 'recallsCampaign',
					},
					{
						name: 'Vehicle Data',
						value: 'vehicle',
					},
					{
						name: 'VIN',
						value: 'vin',
					},
					...(watchlistGate.enabled ? [{ name: 'VIN Watchlist', value: 'watchlist' }] : []),
				],
				default: 'vin',
			},

			// ===== VIN OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['vin'],
					},
				},
				options: [
					{
						name: 'Check Liens and Theft Records',
						value: 'lienTheft',
						action: 'Check liens and theft records',
						description: 'Check for active liens and theft records on a vehicle',
					},
					{
						name: 'Get a Vehicle History Report',
						value: 'history',
						action: 'Get a vehicle history report',
						description: 'Retrieve vehicle history',
					},
					{
						name: 'Get a Vehicle Market Value',
						value: 'marketValue',
						action: 'Get a vehicle market value',
						description: 'Estimate vehicle market value based on VIN',
					},
					{
						name: 'Get Collateral Score',
						value: 'collateralScore',
						action: 'Get a collateral score',
						description:
							'Score the collateral risk of a vehicle for lenders. Billed in usage units. Available on request.',
					},
					{
						name: 'Get International VIN Specs',
						value: 'intVinDecoder',
						action: 'Get international VIN specs',
						description: 'Decode VIN with worldwide support',
					},
					{
						name: 'Get Total Cost of Ownership',
						value: 'tco',
						action: 'Get total cost of ownership',
						description:
							'Project depreciation, energy, insurance, maintenance, and registration costs. Costs 25 credits. Available on request.',
					},
					{
						name: 'Get Vehicle Safety Recalls',
						value: 'recalls',
						action: 'Get vehicle safety recalls',
						description: 'Get safety recall data for a VIN',
					},
					{
						name: 'Get VIN Specs',
						value: 'specs',
						action: 'Get VIN specs',
						description: 'Decode VIN and get full vehicle specifications',
					},
				],
				default: 'specs',
			},

			// ===== LICENSE PLATE OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['plate'],
					},
				},
				options: [
					{
						name: 'Get a License Plate From Image',
						value: 'plateImageRecognition',
						action: 'Get a license plate from image',
						description: 'Read and decode plates from images',
					},
					{
						name: 'Get License Plate Specs',
						value: 'plateDecoder',
						action: 'Get license plate specs',
						description: 'Decode license plate info (plate, country)',
					},
				],
				default: 'plateDecoder',
			},

			// ===== VEHICLE DATA OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
					},
				},
				options: [
					{
						name: 'Classify Vehicle From Image',
						value: 'vehicleClassify',
						action: 'Classify a vehicle from image',
						description: 'Get dimensions from a photo of one US license plate. Costs 9 credits.',
					},
					{
						name: 'Get Safety Recalls by Year/Make/Model',
						value: 'recallsYmm',
						action: 'Get safety recalls by year make and model',
						description: 'Get safety recall data by year, make, and model (no VIN required)',
					},
					{
						name: 'Get Vehicle Dimensions',
						value: 'vehicleDimensions',
						action: 'Get vehicle dimensions',
						description:
							'Get measurements, parking category, and weight class. Costs 2 credits for a VIN or 7 for a plate.',
					},
					{
						name: 'Get Vehicle Images',
						value: 'images',
						action: 'Get vehicle images',
						description: 'Fetch images by make, model, year, trim',
					},
					{
						name: 'Get Vehicle Specs by Year/Make/Model',
						value: 'yearMakeModel',
						action: 'Get vehicle specs by year make and model',
						description: 'Query vehicle by year, make, model and trim (optional)',
					},
					{
						name: 'Get YMM Options',
						value: 'ymmOptions',
						action: 'Get year make model options',
						description:
							'List years, makes, models, trims, or variants for cascading dropdowns',
					},
				],
				default: 'images',
			},

			// ===== DIAGNOSTIC OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['diagnostic'],
					},
				},
				options: [
					{
						name: 'Get a VIN From Image',
						value: 'vinOcr',
						action: 'Get a VIN from image',
						description: 'Extract VINs from images using OCR',
					},
					{
						name: 'Get OBD Code Specs',
						value: 'obdCodesDecoder',
						action: 'Get OBD code specs',
						description: 'Decode OBD error/diagnostic codes',
					},
				],
				default: 'obdCodesDecoder',
			},

			// ===== RECALLS BATCH OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['recallsBatch'],
					},
				},
				options: [
					{
						name: 'Download Results',
						value: 'recallsBatchDownload',
						action: 'Download recalls batch results',
						description: 'Download completed batch recall results as CSV',
					},
					{
						name: 'Get Results',
						value: 'recallsBatchResults',
						action: 'Get recalls batch results',
						description: 'Retrieve completed batch recall results as JSON',
					},
					{
						name: 'Get Status',
						value: 'recallsBatchStatus',
						action: 'Get recalls batch status',
						description: 'Check processing status for a recall batch',
					},
					{
						name: 'Submit Batch',
						value: 'recallsBatchSubmit',
						action: 'Submit a recalls batch',
						description: 'Submit up to 10,000 VINs for asynchronous recall checking',
					},
				],
				default: 'recallsBatchSubmit',
			},

			// ===== RECALLS CAMPAIGN OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['recallsCampaign'],
					},
				},
				options: [
					{
						name: 'Get Campaign',
						value: 'recallsCampaign',
						action: 'Get a recall campaign',
						description: 'Look up a manufacturer recall campaign code. Costs 5 credits.',
					},
					{
						name: 'Get Campaigns in Bulk',
						value: 'recallsCampaignsBulk',
						action: 'Get recall campaigns in bulk',
						description:
							'Look up 1 to 100 campaign codes for one make. Costs 5 credits per matched code.',
					},
				],
				default: 'recallsCampaign',
			},

			// ===== COLLATERAL SCORE BATCH OPERATIONS (Alphabetically sorted) =====
			{
				displayName: 'Operation',
				name: 'operation',
				type: 'options',
				noDataExpression: true,
				displayOptions: {
					show: {
						resource: ['collateralBatch'],
					},
				},
				options: [
					{
						name: 'Get Status',
						value: 'collateralBatchStatus',
						action: 'Get collateral score batch status',
						description: 'Check batch progress, and get every result once it is completed',
					},
					{
						name: 'Submit Batch',
						value: 'collateralBatchSubmit',
						action: 'Submit a collateral score batch',
						description:
							'Submit up to 500 vehicles for asynchronous scoring. Billed in usage units. Available on request.',
					},
				],
				default: 'collateralBatchSubmit',
			},

			// ===== VIN PARAMETERS =====
			{
				displayName: 'VIN',
				name: 'vin',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: [
							'specs',
							'intVinDecoder',
							'history',
							'lienTheft',
							'marketValue',
							'recalls',
							'tco',
							'collateralScore',
						],
					},
				},
				default: '',
				placeholder: 'e.g. WBAFR7C57CC811956',
				description: 'Vehicle Identification Number (17 characters)',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['specs'],
					},
				},
				options: [
					{
						displayName: 'Deep Data',
						name: 'deepdata',
						type: 'boolean',
						default: false,
						description: 'Whether to include detailed specifications',
					},
					{
						displayName: 'Disable International VIN Decoding',
						name: 'disableIntVINDecoding',
						type: 'boolean',
						default: false,
						description: 'Whether to disable international VIN decoding',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['marketValue'],
					},
				},
				options: [
					{
						displayName: 'State',
						name: 'state',
						type: 'string',
						default: '',
						placeholder: 'e.g. CA',
						description: 'US state code for regional pricing adjustments (optional)',
					},
					{
						displayName: 'Mileage',
						name: 'mileage',
						type: 'number',
						default: '',
						placeholder: 'e.g. 45000',
						description: 'Current mileage of the vehicle used to adjust the market value (optional)',
					},
					{
						displayName: 'Condition',
						name: 'condition',
						type: 'options',
						options: [
							{ name: 'Excellent', value: 'excellent' },
							{ name: 'Clean', value: 'clean' },
							{ name: 'Average', value: 'average' },
							{ name: 'Rough', value: 'rough' },
						],
						default: 'average',
						description: 'Overall condition of the vehicle (optional)',
					},
				],
			},
			{
				displayName: 'ZIP Code',
				name: 'zip',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['tco', 'collateralScore'],
					},
				},
				default: '',
				placeholder: 'e.g. 20878',
				description: '5-digit US ZIP code',
			},
			{
				displayName: 'Annual Miles',
				name: 'annualMiles',
				type: 'number',
				required: true,
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['tco'],
					},
				},
				default: '',
				placeholder: 'e.g. 12000',
				description: 'Miles driven per year',
			},
			{
				displayName: 'Mileage',
				name: 'mileage',
				type: 'number',
				required: true,
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['collateralScore'],
					},
				},
				default: '',
				placeholder: 'e.g. 42000',
				description: 'Current odometer reading in miles',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['tco'],
					},
				},
				options: [
					{
						displayName: 'Years',
						name: 'years',
						type: 'number',
						default: 5,
						description: 'Years to project, 1 to 30',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vin'],
						operation: ['collateralScore'],
					},
				},
				options: [
					{
						displayName: 'Loan Term Months',
						name: 'loanTermMonths',
						type: 'number',
						default: 48,
						description: 'Loan term, 1 to 96 months. Adds a forecast at loan maturity.',
					},
				],
			},

			// ===== LICENSE PLATE PARAMETERS =====
			{
				displayName: 'License Plate',
				name: 'plate',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['plate'],
						operation: ['plateDecoder'],
					},
				},
				default: '',
				placeholder: 'e.g. 7XER187',
				description: 'License plate number',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['plate'],
						operation: ['plateDecoder'],
					},
				},
				default: '',
				placeholder: 'e.g. CA',
				description: 'State/Province code (required for US, AU, CA)',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['plate'],
						operation: ['plateDecoder'],
					},
				},
				options: [
					{
						displayName: 'Country',
						name: 'country',
						type: 'string',
						default: 'US',
						placeholder: 'e.g. US',
						description: 'Country code (US, CA, AU, UK, PK) - defaults to US',
					},
					{
						displayName: 'District',
						name: 'district',
						type: 'string',
						default: '',
						placeholder: 'e.g. Islamabad',
						description: 'District (required for Pakistan)',
					},
				],
			},
			{
				displayName: 'Upload URL',
				name: 'uploadUrl',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['plate'],
						operation: ['plateImageRecognition'],
					},
				},
				default: '',
				placeholder: 'e.g. https://api.carsxe.com/img/apis/plate_recognition.JPG',
				description: 'URL of the license plate image to analyze',
			},

			// ===== VEHICLE DATA PARAMETERS =====
			{
				displayName: 'Make',
				name: 'make',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['images', 'yearMakeModel', 'recallsYmm'],
					},
				},
				default: '',
				placeholder: 'e.g. BMW',
				description: 'Vehicle make',
			},
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['images', 'yearMakeModel', 'recallsYmm'],
					},
				},
				default: '',
				placeholder: 'e.g. X5',
				description: 'Vehicle model',
			},
			{
				displayName: 'Year',
				name: 'year',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['yearMakeModel', 'recallsYmm'],
					},
				},
				default: '',
				placeholder: 'e.g. 2012',
				description: 'Vehicle year',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['images'],
					},
				},
				options: [
					{
						displayName: 'Angle',
						name: 'angle',
						type: 'options',
						options: [
							{ name: 'Front', value: 'front' },
							{ name: 'Side', value: 'side' },
							{ name: 'Back', value: 'back' },
						],
						default: 'front',
						description: 'The angle to show the car in',
					},
					{
						displayName: 'Color',
						name: 'color',
						type: 'color',
						default: '',
						placeholder: 'e.g. red',
						description: 'The vehicle color',
					},
					{
						displayName: 'Format',
						name: 'format',
						type: 'options',
						options: [
							{ name: 'JSON', value: 'json' },
							{ name: 'XML', value: 'xml' },
						],
						default: 'json',
						description: 'The format of the response',
					},
					{
						displayName: 'License',
						name: 'license',
						type: 'options',
						options: [
							{ name: 'All', value: '' },
							{ name: 'Modify', value: 'Modify' },
							{ name: 'Modify Commercially', value: 'ModifyCommercially' },
							{ name: 'Public', value: 'Public' },
							{ name: 'Share', value: 'Share' },
							{ name: 'Share Commercially', value: 'ShareCommercially' },
						],
						default: '',
						description: 'Filter images by license type. Leave blank to return all images.',
					},
					{
						displayName: 'Photo Type',
						name: 'photoType',
						type: 'options',
						options: [
							{ name: 'Exterior', value: 'exterior' },
							{ name: 'Interior', value: 'interior' },
							{ name: 'Engine', value: 'engine' },
						],
						default: 'exterior',
						description:
							'Request images of either interior, exterior or engine. Can only be used with year, make, model and trim.',
					},
					{
						displayName: 'Size',
						name: 'size',
						type: 'options',
						options: [
							{ name: 'All', value: 'All' },
							{ name: 'Large', value: 'Large' },
							{ name: 'Medium', value: 'Medium' },
							{ name: 'Small', value: 'Small' },
							{ name: 'Wallpaper', value: 'Wallpaper' },
						],
						default: 'All',
						description: 'The image size. Defaults to all sizes.',
					},
					{
						displayName: 'Transparent',
						name: 'transparent',
						type: 'boolean',
						default: true,
						description:
							'Whether to prioritize images with transparent background. Defaults to true.',
					},
					{
						displayName: 'Trim',
						name: 'trim',
						type: 'string',
						default: '',
						placeholder: 'e.g. xDrive35i',
						description: 'The vehicle trim level',
					},
					{
						displayName: 'Year',
						name: 'year',
						type: 'string',
						default: '',
						placeholder: 'e.g. 2019',
						description: 'The vehicle year',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['yearMakeModel'],
					},
				},
				options: [
					{
						displayName: 'Trim',
						name: 'trim',
						type: 'string',
						default: '',
						placeholder: 'e.g. Gran Turismo',
						description: 'Vehicle trim level (optional)',
					},
				],
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['ymmOptions'],
					},
				},
				options: [
					{
						displayName: 'Dimension',
						name: 'dimension',
						type: 'options',
						options: [
							{ name: 'Makes', value: 'makes' },
							{ name: 'Models', value: 'models' },
							{ name: 'Trims', value: 'trims' },
							{ name: 'Variants', value: 'variants' },
							{ name: 'Years', value: 'years' },
						],
						default: 'years',
						description:
							'Which list to return. Omit all filters to list years; add year/make/model for the next layer.',
					},
					{
						displayName: 'Make',
						name: 'make',
						type: 'string',
						default: '',
						placeholder: 'e.g. Toyota',
						description: 'Filter by manufacturer (required for models)',
					},
					{
						displayName: 'Model',
						name: 'model',
						type: 'string',
						default: '',
						placeholder: 'e.g. Camry',
						description: 'Filter by model (required for trims; usually required for variants)',
					},
					{
						displayName: 'Trim',
						name: 'trim',
						type: 'string',
						default: '',
						placeholder: 'e.g. XLE',
						description: 'Optional substring filter on trim/variant names',
					},
					{
						displayName: 'Year',
						name: 'year',
						type: 'string',
						default: '',
						placeholder: 'e.g. 2026',
						description: 'Filter by model year',
					},
				],
			},
			{
				displayName: 'Look Up By',
				name: 'lookupBy',
				type: 'options',
				required: true,
				options: [
					{ name: 'US License Plate', value: 'plate' },
					{ name: 'VIN', value: 'vin' },
					{ name: 'Year/Make/Model/Trim', value: 'ymmt' },
				],
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
					},
				},
				default: 'vin',
				description: 'How to identify the vehicle',
			},
			{
				displayName: 'VIN',
				name: 'vin',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['vin'],
					},
				},
				default: '',
				placeholder: 'e.g. WBAFR7C57CC811956',
				description: 'Vehicle Identification Number (17 characters)',
			},
			{
				displayName: 'License Plate',
				name: 'plate',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['plate'],
					},
				},
				default: '',
				placeholder: 'e.g. 7XER187',
				description: 'US license plate number',
			},
			{
				displayName: 'State',
				name: 'state',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['plate'],
					},
				},
				default: '',
				placeholder: 'e.g. CA',
				description: 'US state code',
			},
			{
				displayName: 'Year',
				name: 'year',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['ymmt'],
					},
				},
				default: '',
				placeholder: 'e.g. 2023',
				description: 'Vehicle year',
			},
			{
				displayName: 'Make',
				name: 'make',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['ymmt'],
					},
				},
				default: '',
				placeholder: 'e.g. Toyota',
				description: 'Vehicle make',
			},
			{
				displayName: 'Model',
				name: 'model',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['ymmt'],
					},
				},
				default: '',
				placeholder: 'e.g. Camry',
				description: 'Vehicle model',
			},
			{
				displayName: 'Trim',
				name: 'trim',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleDimensions'],
						lookupBy: ['ymmt'],
					},
				},
				default: '',
				placeholder: 'e.g. LE',
				description:
					'Vehicle trim level. If it matches several styles, the error lists the exact trims to retry with.',
			},
			{
				displayName: 'Upload URL',
				name: 'uploadUrl',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['vehicle'],
						operation: ['vehicleClassify'],
					},
				},
				default: '',
				placeholder: 'e.g. https://example.com/us-plate.jpg',
				description: 'Public URL of an image that shows exactly one US license plate',
			},

			// ===== RECALLS BATCH PARAMETERS =====
			{
				displayName: 'VINs',
				name: 'vins',
				type: 'string',
				typeOptions: {
					rows: 5,
				},
				displayOptions: {
					show: {
						resource: ['recallsBatch'],
						operation: ['recallsBatchSubmit'],
					},
				},
				default: '',
				placeholder: 'e.g. 1HGBH41JXMN109186\n5YJSA1E26HF000001',
				description:
					'VINs to check (one per line or comma-separated). Provide VINs, CSV, or CSV URL — at least one is required.',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['recallsBatch'],
						operation: ['recallsBatchSubmit'],
					},
				},
				options: [
					{
						displayName: 'CSV',
						name: 'csv',
						type: 'string',
						typeOptions: {
							rows: 4,
						},
						default: '',
						description: 'Inline CSV text containing VINs (one per line, or a single vin column)',
					},
					{
						displayName: 'CSV URL',
						name: 'csvUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://docs.google.com/spreadsheets/d/SHEET_ID/edit',
						description:
							'HTTPS URL to a CSV of VINs (Google Sheets, S3, Dropbox, and other allowed hosts)',
					},
					{
						displayName: 'Webhook URL',
						name: 'webhookUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://your-server.com/webhook',
						description: 'HTTPS URL to notify when the batch finishes',
					},
				],
			},
			{
				displayName: 'Batch ID',
				name: 'batchId',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['recallsBatch'],
						operation: ['recallsBatchStatus', 'recallsBatchResults', 'recallsBatchDownload'],
					},
				},
				default: '',
				placeholder: 'e.g. brb_mnablbn7_wvbaqv',
				description: 'Batch ID returned by Submit Batch',
			},

			// ===== RECALLS CAMPAIGN PARAMETERS =====
			{
				displayName: 'Make',
				name: 'make',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['recallsCampaign'],
						operation: ['recallsCampaign', 'recallsCampaignsBulk'],
					},
				},
				default: '',
				placeholder: 'e.g. Volkswagen',
				description: 'Vehicle make',
			},
			{
				displayName: 'Campaign Code',
				name: 'code',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['recallsCampaign'],
						operation: ['recallsCampaign'],
					},
				},
				default: '',
				placeholder: 'e.g. 37M2',
				description: 'Manufacturer recall campaign code',
			},
			{
				displayName: 'Campaign Codes',
				name: 'codes',
				type: 'string',
				required: true,
				typeOptions: {
					rows: 5,
				},
				displayOptions: {
					show: {
						resource: ['recallsCampaign'],
						operation: ['recallsCampaignsBulk'],
					},
				},
				default: '',
				placeholder: 'e.g. 37M2, 24TT',
				description: '1 to 100 campaign codes (one per line or comma-separated)',
			},

			// ===== COLLATERAL SCORE BATCH PARAMETERS =====
			{
				displayName: 'Vehicles',
				name: 'vehicles',
				type: 'json',
				required: true,
				displayOptions: {
					show: {
						resource: ['collateralBatch'],
						operation: ['collateralBatchSubmit'],
					},
				},
				default:
					'[\n  { "vin": "3TMKB5FNXRM012539", "mileage": 42000, "zip": "20878", "loan_term_months": 48 }\n]',
				description:
					'JSON array of 1 to 500 vehicles. Each needs vin, mileage, and zip, and can have loan_term_months.',
			},
			{
				displayName: 'Additional Options',
				name: 'additionalOptions',
				type: 'collection',
				placeholder: 'Add Option',
				default: {},
				displayOptions: {
					show: {
						resource: ['collateralBatch'],
						operation: ['collateralBatchSubmit'],
					},
				},
				options: [
					{
						displayName: 'Webhook URL',
						name: 'webhookUrl',
						type: 'string',
						default: '',
						placeholder: 'e.g. https://your-server.com/webhook',
						description: 'HTTPS URL to notify when the batch finishes',
					},
				],
			},
			{
				displayName: 'Batch ID',
				name: 'batchId',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['collateralBatch'],
						operation: ['collateralBatchStatus'],
					},
				},
				default: '',
				placeholder: 'e.g. 8k2Yw1QeR4tTnVb7XcZa',
				description: 'Batch ID returned by Submit Batch',
			},

			// ===== DIAGNOSTIC PARAMETERS =====
			{
				displayName: 'OBD Code',
				name: 'code',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['diagnostic'],
						operation: ['obdCodesDecoder'],
					},
				},
				default: '',
				placeholder: 'e.g. P0115',
				description: 'OBD error/diagnostic code',
			},
			{
				displayName: 'Upload URL',
				name: 'uploadUrl',
				type: 'string',
				required: true,
				displayOptions: {
					show: {
						resource: ['diagnostic'],
						operation: ['vinOcr'],
					},
				},
				default: '',
				placeholder: 'e.g. https://api.carsxe.com/img/apis/plate_recognition.JPG',
				description: 'URL of the VIN image to extract text from',
			},
			...(watchlistGate.enabled ? watchlistProperties : []),
		],
	};

	async execute(this: IExecuteFunctions): Promise<INodeExecutionData[][]> {
		const items = this.getInputData();
		const returnData: INodeExecutionData[] = [];

		for (let i = 0; i < items.length; i++) {
			try {
				const resource = this.getNodeParameter('resource', i) as string;
				const operation = this.getNodeParameter('operation', i) as string;

				let endpoint = '';
				let method: 'GET' | 'POST' | 'DELETE' = 'GET';
				let parseJson = true;
				const qs: IDataObject = {
					source: 'n8n',
				};
				let body: IDataObject | undefined;

				// The resource is hidden, but a hand-edited workflow could still name its operations
				if (operation.startsWith('watchlist') && !watchlistGate.enabled) {
					throw new NodeOperationError(this.getNode(), 'VIN Watchlist is not available yet', {
						itemIndex: i,
					});
				}

				// Build endpoint and query parameters based on operation
				switch (operation) {
					case 'specs': {
						endpoint = '/specs';
						qs.vin = this.getNodeParameter('vin', i) as string;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.deepdata) qs.deepdata = additionalOptions.deepdata;
						if (additionalOptions.disableIntVINDecoding)
							qs.disableIntVINDecoding = additionalOptions.disableIntVINDecoding;
						break;
					}

					case 'intVinDecoder': {
						endpoint = '/v1/international-vin-decoder';
						qs.vin = this.getNodeParameter('vin', i) as string;
						break;
					}

					case 'plateDecoder': {
						endpoint = '/v2/platedecoder';
						qs.plate = this.getNodeParameter('plate', i) as string;
						qs.state = this.getNodeParameter('state', i) as string;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;

						// Country defaults to US if not provided
						qs.country = (additionalOptions.country as string) || 'US';

						if (additionalOptions.district) qs.district = additionalOptions.district;
						break;
					}

					case 'marketValue': {
						endpoint = '/v2/marketvalue';
						qs.vin = this.getNodeParameter('vin', i) as string;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.state) qs.state = additionalOptions.state;
						if (additionalOptions.mileage) qs.mileage = additionalOptions.mileage;
						if (additionalOptions.condition) qs.condition = additionalOptions.condition;
						break;
					}

					case 'history': {
						endpoint = '/history';
						qs.vin = this.getNodeParameter('vin', i) as string;
						break;
					}

					case 'lienTheft': {
						endpoint = '/v1/lien-theft';
						qs.vin = this.getNodeParameter('vin', i) as string;
						break;
					}

					case 'images': {
						endpoint = '/images';
						qs.make = this.getNodeParameter('make', i) as string;
						qs.model = this.getNodeParameter('model', i) as string;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.year) qs.year = additionalOptions.year;
						if (additionalOptions.color) qs.color = additionalOptions.color;
						if (additionalOptions.trim) qs.trim = additionalOptions.trim;
						if (additionalOptions.transparent) qs.transparent = additionalOptions.transparent;
						if (additionalOptions.angle) qs.angle = additionalOptions.angle;
						if (additionalOptions.photoType) qs.photoType = additionalOptions.photoType;
						if (additionalOptions.size) qs.size = additionalOptions.size;
						if (additionalOptions.license) qs.license = additionalOptions.license;
						break;
					}

					case 'recalls': {
						endpoint = '/v1/recalls';
						qs.vin = this.getNodeParameter('vin', i) as string;
						break;
					}

					case 'plateImageRecognition': {
						method = 'POST';
						endpoint = '/platerecognition';
						const uploadUrl = this.getNodeParameter('uploadUrl', i) as string;
						body = { upload_url: uploadUrl };
						break;
					}

					case 'vinOcr': {
						method = 'POST';
						endpoint = '/v1/vinocr';
						const uploadUrl = this.getNodeParameter('uploadUrl', i) as string;
						body = { upload_url: uploadUrl };
						break;
					}

					case 'yearMakeModel': {
						endpoint = '/v1/ymm';
						qs.year = this.getNodeParameter('year', i) as string;
						qs.make = this.getNodeParameter('make', i) as string;
						qs.model = this.getNodeParameter('model', i) as string;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.trim) qs.trim = additionalOptions.trim;
						break;
					}

					case 'obdCodesDecoder': {
						endpoint = '/obdcodesdecoder';
						qs.code = this.getNodeParameter('code', i) as string;
						break;
					}

					case 'recallsYmm': {
						endpoint = '/v1/recalls-ymm';
						qs.year = this.getNodeParameter('year', i) as string;
						qs.make = this.getNodeParameter('make', i) as string;
						qs.model = this.getNodeParameter('model', i) as string;
						break;
					}

					case 'ymmOptions': {
						endpoint = '/v1/ymm-options';
						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.dimension) qs.dimension = additionalOptions.dimension;
						if (additionalOptions.year) qs.year = additionalOptions.year;
						if (additionalOptions.make) qs.make = additionalOptions.make;
						if (additionalOptions.model) qs.model = additionalOptions.model;
						if (additionalOptions.trim) qs.trim = additionalOptions.trim;
						break;
					}

					case 'recallsBatchSubmit': {
						method = 'POST';
						endpoint = '/v1/recalls-batch/submit';
						const vins = parseList(this.getNodeParameter('vins', i, ''));
						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						body = {};
						if (vins.length) body.vins = vins;
						if (additionalOptions.csv) body.csv = additionalOptions.csv;
						if (additionalOptions.csvUrl) body.csvUrl = additionalOptions.csvUrl;
						if (additionalOptions.webhookUrl) body.webhookUrl = additionalOptions.webhookUrl;
						if (!body.vins && !body.csv && !body.csvUrl) {
							throw new NodeOperationError(
								this.getNode(),
								'Provide at least one of VINs, CSV, or CSV URL',
								{ itemIndex: i },
							);
						}
						break;
					}

					case 'recallsBatchStatus': {
						endpoint = '/v1/recalls-batch/status';
						qs.batchId = this.getNodeParameter('batchId', i) as string;
						break;
					}

					case 'recallsBatchResults': {
						endpoint = '/v1/recalls-batch/results';
						qs.batchId = this.getNodeParameter('batchId', i) as string;
						break;
					}

					case 'recallsBatchDownload': {
						endpoint = '/v1/recalls-batch/download';
						qs.batchId = this.getNodeParameter('batchId', i) as string;
						parseJson = false;
						break;
					}

					case 'recallsCampaign': {
						endpoint = '/v1/recalls-campaigns';
						qs.make = this.getNodeParameter('make', i) as string;
						qs.code = this.getNodeParameter('code', i) as string;
						break;
					}

					case 'recallsCampaignsBulk': {
						method = 'POST';
						endpoint = '/v1/recalls-campaigns/bulk';
						body = {
							make: this.getNodeParameter('make', i) as string,
							codes: parseList(this.getNodeParameter('codes', i)),
						};
						break;
					}

					case 'vehicleDimensions': {
						endpoint = '/v1/vehicle/dimensions';
						const lookupBy = this.getNodeParameter('lookupBy', i) as string;
						// The API accepts exactly one way to identify the vehicle
						if (lookupBy === 'plate') {
							qs.plate = this.getNodeParameter('plate', i) as string;
							qs.state = this.getNodeParameter('state', i) as string;
						} else if (lookupBy === 'ymmt') {
							qs.year = this.getNodeParameter('year', i) as string;
							qs.make = this.getNodeParameter('make', i) as string;
							qs.model = this.getNodeParameter('model', i) as string;
							qs.trim = this.getNodeParameter('trim', i) as string;
						} else {
							qs.vin = this.getNodeParameter('vin', i) as string;
						}
						break;
					}

					case 'vehicleClassify': {
						method = 'POST';
						endpoint = '/v1/vehicle/classify';
						const uploadUrl = this.getNodeParameter('uploadUrl', i) as string;
						body = { upload_url: uploadUrl };
						break;
					}

					case 'tco': {
						endpoint = '/v1/vehicle/tco';
						qs.vin = this.getNodeParameter('vin', i) as string;
						qs.zip = this.getNodeParameter('zip', i) as string;
						qs.annual_miles = this.getNodeParameter('annualMiles', i) as number;

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.years) qs.years = additionalOptions.years;
						break;
					}

					case 'collateralScore': {
						method = 'POST';
						endpoint = '/v1/vehicle/collateral-score';
						const vehicle: IDataObject = {
							vin: this.getNodeParameter('vin', i) as string,
							mileage: this.getNodeParameter('mileage', i) as number,
							zip: this.getNodeParameter('zip', i) as string,
						};

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.loanTermMonths)
							vehicle.loan_term_months = additionalOptions.loanTermMonths;
						body = normalizeVehicle(vehicle) as IDataObject;
						break;
					}

					case 'collateralBatchSubmit': {
						method = 'POST';
						endpoint = '/v1/vehicle/collateral-score/batch';
						const vehicles = parseJsonField(this.getNodeParameter('vehicles', i));
						if (!Array.isArray(vehicles) || !vehicles.length) {
							throw new NodeOperationError(
								this.getNode(),
								'Vehicles must be a JSON array with at least one vehicle',
								{ itemIndex: i },
							);
						}
						body = { vehicles: vehicles.map(normalizeVehicle) as IDataObject[] };

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.webhookUrl) body.webhook_url = additionalOptions.webhookUrl;
						break;
					}

					case 'collateralBatchStatus': {
						endpoint = '/v1/vehicle/collateral-score/batch';
						qs.batch_id = this.getNodeParameter('batchId', i) as string;
						break;
					}

					case 'watchlistList': {
						endpoint = '/v1/watchlist';
						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.limit) qs.limit = additionalOptions.limit;
						if (additionalOptions.cursor) qs.cursor = additionalOptions.cursor;
						break;
					}

					case 'watchlistEvents': {
						endpoint = '/v1/watchlist/events';
						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.limit) qs.limit = additionalOptions.limit;
						if (additionalOptions.cursor) qs.cursor = additionalOptions.cursor;
						break;
					}

					case 'watchlistDashboard': {
						endpoint = '/v1/watchlist/dashboard';
						break;
					}

					case 'watchlistRegister': {
						method = 'POST';
						endpoint = '/v1/watchlist/register';
						body = {
							vins: parseList(this.getNodeParameter('vins', i)),
							events: this.getNodeParameter('events', i) as string[],
							webhook_url: this.getNodeParameter('webhookUrl', i) as string,
						};

						const additionalOptions = this.getNodeParameter(
							'additionalOptions',
							i,
							{},
						) as IDataObject;
						if (additionalOptions.metadata !== undefined) {
							const metadata = parseJsonField(additionalOptions.metadata);
							if (!metadata || typeof metadata !== 'object' || Array.isArray(metadata)) {
								throw new NodeOperationError(this.getNode(), 'Metadata must be a JSON object', {
									itemIndex: i,
								});
							}
							body.metadata = metadata as IDataObject;
						}
						const valueAlert: IDataObject = {};
						if (additionalOptions.intervalDays)
							valueAlert.interval_days = parseNumber(additionalOptions.intervalDays) as number;
						if (additionalOptions.thresholdPercent)
							valueAlert.threshold_percent = parseNumber(
								additionalOptions.thresholdPercent,
							) as number;
						if (additionalOptions.comparisonDays)
							valueAlert.comparison_days = parseNumber(additionalOptions.comparisonDays) as number;
						if (Object.keys(valueAlert).length) body.value_alert = valueAlert;
						break;
					}

					case 'watchlistTest': {
						method = 'POST';
						endpoint = '/v1/watchlist/test';
						body = { vin: this.getNodeParameter('vin', i) as string };
						break;
					}

					case 'watchlistUnregister': {
						method = 'DELETE';
						endpoint = '/v1/watchlist/unregister';
						if (this.getNodeParameter('confirmUnregister', i, false) !== true) {
							throw new NodeOperationError(
								this.getNode(),
								'Turn on Confirm Removal to permanently remove these VINs. Nothing was removed.',
								{ itemIndex: i },
							);
						}
						body = { vins: parseList(this.getNodeParameter('vins', i)) };
						break;
					}

					default:
						throw new NodeOperationError(
							this.getNode(),
							`Unknown operation: ${operation} for resource: ${resource}`,
							{ itemIndex: i },
						);
				}

				// Make API request
				const options: IHttpRequestOptions = {
					method,
					baseURL: 'https://api.carsxe.com',
					url: endpoint,
					qs,
					json: parseJson,
					ignoreHttpStatusErrors: true,
					returnFullResponse: true,
				};

				if (method !== 'GET') {
					options.headers = {
						'Content-Type': 'application/json',
					};
					options.body = body;
				}

				const fullResponse = await this.helpers.httpRequestWithAuthentication.call(
					this,
					'carsXEApi',
					options,
				);
				const statusCode = fullResponse.statusCode;
				let response = fullResponse.body;

				if (typeof response === 'string') {
					const trimmed = response.trim();
					if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
						try {
							response = JSON.parse(trimmed);
						} catch {
							// Keep the raw string (e.g. CSV download)
						}
					}
				}

				if (typeof response === 'string') {
					if (statusCode >= 400) {
						throw new NodeOperationError(
							this.getNode(),
							`CarsXE API Error (${statusCode}): ${response}`,
							{ itemIndex: i },
						);
					}

					returnData.push({
						json: {
							success: true,
							batchId: qs.batchId,
							csv: response,
						},
						pairedItem: { item: i },
					});
					continue;
				}

				// Handle HTTP error status codes (401, 403, 404, 500, etc.)
				if (statusCode >= 400) {
					const errorResponse = {
						success: false,
						statusCode,
						error: response.error || response.message || `HTTP ${statusCode} Error`,
						error_description:
							response.error_description || response.details || response.message || '',
						fullResponse: response,
						_metadata: {
							resource,
							operation,
							timestamp: new Date().toISOString(),
							itemIndex: i,
						},
					};

					if (this.continueOnFail()) {
						returnData.push({
							json: errorResponse as IDataObject,
							pairedItem: { item: i },
						});
						continue;
					}

					// Build detailed error message
					const errorMessage = response.error || response.message || `HTTP ${statusCode} Error`;
					const errorDetails = response.error_description || response.details || '';

					throw new NodeOperationError(
						this.getNode(),
						`CarsXE API Error (${statusCode}): ${errorMessage}${errorDetails ? ' - ' + errorDetails : ''}`,
						{
							itemIndex: i,
							description: `Full API Response:\n${JSON.stringify(response, null, 2)}`,
						},
					);
				}

				// Check if API returned success: false in response body
				if (response && response.success === false) {
					const errorResponse = {
						...response,
						_metadata: {
							resource,
							operation,
							timestamp: new Date().toISOString(),
							itemIndex: i,
						},
					};

					if (this.continueOnFail()) {
						returnData.push({
							json: errorResponse as IDataObject,
							pairedItem: { item: i },
						});
						continue;
					}

					const errorMessage = response.error || response.message || 'API request failed';
					const errorDetails = response.error_description || response.details || '';

					throw new NodeOperationError(
						this.getNode(),
						`CarsXE API Error: ${errorMessage}${errorDetails ? ' - ' + errorDetails : ''}`,
						{
							itemIndex: i,
							description: `Full API Response:\n${JSON.stringify(response, null, 2)}`,
						},
					);
				}

				// Success - return the whole response
				returnData.push({
					json: response as IDataObject,
					pairedItem: { item: i },
				});
			} catch (error: unknown) {
				if (this.continueOnFail()) {
					let errorType = 'Error';
					let errorMessage = 'Unknown error';
					let statusCode: number | string = 'unknown';
					let responseData: unknown = null;

					if (error instanceof Error) {
						errorType = error.constructor.name;
						errorMessage = error.message;
					}

					// Narrow axios-style error shape safely
					if (typeof error === 'object' && error !== null && 'response' in error) {
						const errObj = error as {
							response?: {
								status?: number;
								data?: unknown;
							};
							statusCode?: number;
						};

						statusCode = errObj.response?.status ?? errObj.statusCode ?? 'unknown';

						responseData = errObj.response?.data ?? null;
					}

					let safeResponseData: IDataObject | IDataObject[] | GenericValue | GenericValue[] | null =
						null;

					if (responseData && typeof responseData === 'object') {
						safeResponseData = responseData as IDataObject;
					} else {
						safeResponseData = { value: responseData } as IDataObject;
					}

					const errorJson: IDataObject = {
						success: false,
						error: true,
						errorType,
						errorMessage,
						statusCode,
						responseData: safeResponseData,
						resource: this.getNodeParameter('resource', i, 'unknown') as string,
						operation: this.getNodeParameter('operation', i, 'unknown') as string,
						timestamp: new Date().toISOString(),
						itemIndex: i,
					};

					returnData.push({
						json: errorJson,
						pairedItem: { item: i },
					});
					continue;
				}
				throw new NodeApiError(this.getNode(), error as JsonObject);
			}
		}
		return [returnData];
	}
}
