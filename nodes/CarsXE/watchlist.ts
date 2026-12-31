import { INodeProperties } from 'n8n-workflow';

// VIN Watchlist is not on in production yet, so its operations would only return 404.
// Keep it off here until it is: the resource is hidden and execute() refuses its operations.
// This is a constant because n8n does not allow community nodes to read environment variables.
export const watchlistGate = { enabled: false };

export const watchlistProperties: INodeProperties[] = [
	// ===== VIN WATCHLIST OPERATIONS (Alphabetically sorted) =====
	{
		displayName: 'Operation',
		name: 'operation',
		type: 'options',
		noDataExpression: true,
		displayOptions: {
			show: {
				resource: ['watchlist'],
			},
		},
		options: [
			{
				name: 'Get Dashboard',
				value: 'watchlistDashboard',
				action: 'Get the watchlist dashboard',
				description: 'Summarize monitored VINs, recall exposure, and webhook health',
			},
			{
				name: 'List Events',
				value: 'watchlistEvents',
				action: 'List watchlist events',
				description: 'List events and their webhook delivery status',
			},
			{
				name: 'List VINs',
				value: 'watchlistList',
				action: 'List the vehicles on the watchlist',
				description: 'List monitored VINs, event preferences, and webhook health',
			},
			{
				name: 'Register VINs',
				value: 'watchlistRegister',
				action: 'Register vehicles on the watchlist',
				description:
					'Add or update up to 25 monitored VINs. The output contains the webhook signing secrets.',
			},
			{
				name: 'Send Test Event',
				value: 'watchlistTest',
				action: 'Send a watchlist test event',
				description: 'Send a test event to the webhook of a monitored VIN',
			},
			{
				name: 'Unregister VINs (Destructive)',
				value: 'watchlistUnregister',
				action: 'Unregister vehicles from the watchlist destructive',
				description:
					'DESTRUCTIVE: permanently remove up to 25 VINs and cancel their pending webhooks',
			},
		],
		default: 'watchlistList',
	},

	// ===== VIN WATCHLIST PARAMETERS =====
	{
		displayName: 'VINs',
		name: 'vins',
		type: 'string',
		required: true,
		typeOptions: {
			rows: 5,
		},
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistRegister', 'watchlistUnregister'],
			},
		},
		default: '',
		placeholder: 'e.g. 1HGCV1F34LA000001',
		description: 'Up to 25 VINs (one per line or comma-separated)',
	},
	{
		displayName: 'Confirm Removal',
		name: 'confirmUnregister',
		type: 'boolean',
		required: true,
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistUnregister'],
			},
		},
		default: false,
		description:
			'Whether to permanently remove these VINs from the watchlist. Nothing is removed unless this is on.',
	},
	{
		displayName: 'Events',
		name: 'events',
		type: 'multiOptions',
		required: true,
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistRegister'],
			},
		},
		options: [
			{ name: 'New Recall', value: 'recall_new' },
			{ name: 'Recall Remedy Available', value: 'recall_remedy_available' },
			{ name: 'Value Shift', value: 'value_shift' },
		],
		default: [],
		description: 'Events that call the webhook',
	},
	{
		displayName: 'Webhook URL',
		name: 'webhookUrl',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistRegister'],
			},
		},
		default: '',
		placeholder: 'e.g. https://your-server.com/webhook',
		description: 'Public HTTPS URL that receives the events',
	},
	{
		displayName: 'Additional Options',
		name: 'additionalOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistRegister'],
			},
		},
		options: [
			{
				displayName: 'Comparison Days',
				name: 'comparisonDays',
				type: 'number',
				default: 30,
				description: 'Days to compare the value over, 1 to 90 (Value Shift only)',
			},
			{
				displayName: 'Interval Days',
				name: 'intervalDays',
				type: 'number',
				default: 1,
				description: 'Days between value checks, 1 to 30 (Value Shift only)',
			},
			{
				displayName: 'Metadata',
				name: 'metadata',
				type: 'json',
				default: '{}',
				description: 'JSON object to store with each VIN and send with its events',
			},
			{
				displayName: 'Threshold Percent',
				name: 'thresholdPercent',
				type: 'number',
				typeOptions: {
					numberPrecision: 2,
				},
				default: 5,
				description: 'Value change that sends an event, 0.01 to 100 (Value Shift only)',
			},
		],
	},
	{
		displayName: 'VIN',
		name: 'vin',
		type: 'string',
		required: true,
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistTest'],
			},
		},
		default: '',
		placeholder: 'e.g. 1HGCV1F34LA000001',
		description: 'Monitored VIN whose webhook gets the test event',
	},
	{
		displayName: 'Additional Options',
		name: 'additionalOptions',
		type: 'collection',
		placeholder: 'Add Option',
		default: {},
		displayOptions: {
			show: {
				resource: ['watchlist'],
				operation: ['watchlistList', 'watchlistEvents'],
			},
		},
		options: [
			{
				displayName: 'Cursor',
				name: 'cursor',
				type: 'string',
				default: '',
				description: 'The next_cursor value from the previous page',
			},
			{
				displayName: 'Limit',
				name: 'limit',
				type: 'number',
				typeOptions: {
					minValue: 1,
					maxValue: 250,
				},
				default: 50,
				description: 'Max number of results to return',
			},
		],
	},
];
