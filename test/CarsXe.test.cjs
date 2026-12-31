// Runs the built node with mocked HTTP. No request leaves the machine.
const assert = require('node:assert/strict');
const { beforeEach, test } = require('node:test');
const { NodeHelpers } = require('n8n-workflow');
const { CarsXe } = require('../dist/nodes/CarsXE/CarsXe.node.js');
const { watchlistGate } = require('../dist/nodes/CarsXE/watchlist.js');

const VIN = '3TMKB5FNXRM012539';

beforeEach(() => {
	watchlistGate.enabled = false;
});

/** Runs one item. n8n's own helper fills in the defaults and drops parameters that the UI hides. */
async function run(parameters, { reply = {}, continueOnFail = false } = {}) {
	const nodeType = new CarsXe();
	const node = { name: 'CarsXE', type: 'carsXe', typeVersion: 1, position: [0, 0], parameters };
	const { properties } = nodeType.description;
	const resolved = NodeHelpers.getNodeParameters(
		properties,
		parameters,
		true,
		false,
		node,
		nodeType.description,
	);
	const requests = [];
	const context = {
		getInputData: () => [{ json: {} }],
		getNode: () => node,
		continueOnFail: () => continueOnFail,
		getNodeParameter(name, _index, fallback) {
			const value = resolved[name] ?? fallback;
			if (value === undefined) throw new Error(`Could not get parameter "${name}"`);
			return value;
		},
		helpers: {
			async httpRequestWithAuthentication(credential, options) {
				assert.equal(credential, 'carsXEApi');
				requests.push(options);
				return { statusCode: 200, body: { success: true }, ...reply };
			},
		},
	};
	let output, error;
	try {
		[output] = await nodeType.execute.call(context);
	} catch (thrown) {
		error = thrown;
	}
	return { requests, output, error };
}

const errorText = (error) =>
	[error?.message, error?.description, ...(error?.messages ?? [])].join('\n');

/** [name, parameters, method, path, query without `source`, body] */
const operations = [
	[
		'tco',
		{ resource: 'vin', operation: 'tco', vin: VIN, zip: '20878', annualMiles: 0 },
		'GET',
		'/v1/vehicle/tco',
		{ vin: VIN, zip: '20878', annual_miles: 0 },
	],
	[
		'tco with years',
		{
			resource: 'vin',
			operation: 'tco',
			vin: VIN,
			zip: '20878',
			annualMiles: 12000,
			additionalOptions: { years: 3 },
		},
		'GET',
		'/v1/vehicle/tco',
		{ vin: VIN, zip: '20878', annual_miles: 12000, years: 3 },
	],
	[
		'collateral score',
		{ resource: 'vin', operation: 'collateralScore', vin: VIN, zip: '20878', mileage: 0 },
		'POST',
		'/v1/vehicle/collateral-score',
		{},
		{ vin: VIN, mileage: 0, zip: '20878' },
	],
	[
		'collateral score with text numbers from an expression',
		{
			resource: 'vin',
			operation: 'collateralScore',
			vin: VIN,
			zip: 20878,
			mileage: '42000',
			additionalOptions: { loanTermMonths: '48' },
		},
		'POST',
		'/v1/vehicle/collateral-score',
		{},
		{ vin: VIN, mileage: 42000, zip: '20878', loan_term_months: 48 },
	],
	[
		'collateral score with an invalid number',
		{ resource: 'vin', operation: 'collateralScore', vin: VIN, zip: '20878', mileage: '42k' },
		'POST',
		'/v1/vehicle/collateral-score',
		{},
		{ vin: VIN, mileage: '42k', zip: '20878' },
	],
	[
		'collateral score batch submit',
		{
			resource: 'collateralBatch',
			operation: 'collateralBatchSubmit',
			vehicles: `[{ "vin": "${VIN}", "mileage": 42000, "zip": "20878" }]`,
			additionalOptions: { webhookUrl: 'https://example.com/hook' },
		},
		'POST',
		'/v1/vehicle/collateral-score/batch',
		{},
		{
			vehicles: [{ vin: VIN, mileage: 42000, zip: '20878' }],
			webhook_url: 'https://example.com/hook',
		},
	],
	[
		'collateral score batch submit with an array from an expression',
		{
			resource: 'collateralBatch',
			operation: 'collateralBatchSubmit',
			vehicles: [{ vin: VIN, mileage: '1', zip: 20878, loan_term_months: '48' }, 'bad'],
		},
		'POST',
		'/v1/vehicle/collateral-score/batch',
		{},
		{ vehicles: [{ vin: VIN, mileage: 1, zip: '20878', loan_term_months: 48 }, 'bad'] },
	],
	[
		'collateral score batch status',
		{ resource: 'collateralBatch', operation: 'collateralBatchStatus', batchId: 'batch1' },
		'GET',
		'/v1/vehicle/collateral-score/batch',
		{ batch_id: 'batch1' },
	],
	[
		'dimensions by VIN',
		{ resource: 'vehicle', operation: 'vehicleDimensions', vin: VIN, plate: 'HIDDEN' },
		'GET',
		'/v1/vehicle/dimensions',
		{ vin: VIN },
	],
	[
		'dimensions by plate',
		{
			resource: 'vehicle',
			operation: 'vehicleDimensions',
			lookupBy: 'plate',
			plate: '7XER187',
			state: 'CA',
		},
		'GET',
		'/v1/vehicle/dimensions',
		{ plate: '7XER187', state: 'CA' },
	],
	[
		'dimensions by year, make, model, and trim',
		{
			resource: 'vehicle',
			operation: 'vehicleDimensions',
			lookupBy: 'ymmt',
			year: '2023',
			make: 'Toyota',
			model: 'Camry',
			trim: 'LE',
		},
		'GET',
		'/v1/vehicle/dimensions',
		{ year: '2023', make: 'Toyota', model: 'Camry', trim: 'LE' },
	],
	[
		'classify',
		{ resource: 'vehicle', operation: 'vehicleClassify', uploadUrl: 'https://example.com/us.jpg' },
		'POST',
		'/v1/vehicle/classify',
		{},
		{ upload_url: 'https://example.com/us.jpg' },
	],
	[
		'recall campaign',
		{
			resource: 'recallsCampaign',
			operation: 'recallsCampaign',
			make: 'volkswagen',
			code: '37M2',
		},
		'GET',
		'/v1/recalls-campaigns',
		{ make: 'volkswagen', code: '37M2' },
	],
	[
		'recall campaigns in bulk',
		{
			resource: 'recallsCampaign',
			operation: 'recallsCampaignsBulk',
			make: 'volkswagen',
			codes: '24TT, 37M2\n\nVWP 14 03',
		},
		'POST',
		'/v1/recalls-campaigns/bulk',
		{},
		{ make: 'volkswagen', codes: ['24TT', '37M2', 'VWP 14 03'] },
	],
	[
		'recalls batch submit',
		{ resource: 'recallsBatch', operation: 'recallsBatchSubmit', vins: `${VIN}\n, ${VIN}` },
		'POST',
		'/v1/recalls-batch/submit',
		{},
		{ vins: [VIN, VIN] },
	],
];

const watchlistOperations = [
	[
		'watchlist list',
		{
			resource: 'watchlist',
			operation: 'watchlistList',
			additionalOptions: { limit: 10, cursor: 'next' },
		},
		'GET',
		'/v1/watchlist',
		{ limit: 10, cursor: 'next' },
	],
	[
		'watchlist events',
		{ resource: 'watchlist', operation: 'watchlistEvents' },
		'GET',
		'/v1/watchlist/events',
		{},
	],
	[
		'watchlist dashboard',
		{ resource: 'watchlist', operation: 'watchlistDashboard' },
		'GET',
		'/v1/watchlist/dashboard',
		{},
	],
	[
		'watchlist register',
		{
			resource: 'watchlist',
			operation: 'watchlistRegister',
			vins: VIN,
			events: ['recall_new', 'value_shift'],
			webhookUrl: 'https://example.com/hook',
			additionalOptions: {
				metadata: '{ "fleet_id": "one" }',
				intervalDays: 7,
				thresholdPercent: 2.5,
				comparisonDays: 14,
			},
		},
		'POST',
		'/v1/watchlist/register',
		{},
		{
			vins: [VIN],
			events: ['recall_new', 'value_shift'],
			webhook_url: 'https://example.com/hook',
			metadata: { fleet_id: 'one' },
			value_alert: { interval_days: 7, threshold_percent: 2.5, comparison_days: 14 },
		},
	],
	[
		'watchlist register without options',
		{
			resource: 'watchlist',
			operation: 'watchlistRegister',
			vins: VIN,
			events: ['recall_new'],
			webhookUrl: 'https://example.com/hook',
		},
		'POST',
		'/v1/watchlist/register',
		{},
		{ vins: [VIN], events: ['recall_new'], webhook_url: 'https://example.com/hook' },
	],
	[
		'watchlist test event',
		{ resource: 'watchlist', operation: 'watchlistTest', vin: VIN },
		'POST',
		'/v1/watchlist/test',
		{},
		{ vin: VIN },
	],
	[
		'watchlist unregister',
		{
			resource: 'watchlist',
			operation: 'watchlistUnregister',
			vins: VIN,
			confirmUnregister: true,
		},
		'DELETE',
		'/v1/watchlist/unregister',
		{},
		{ vins: [VIN] },
	],
];

for (const [name, parameters, method, url, query, body] of [
	...operations,
	...watchlistOperations,
]) {
	test(`${name} sends ${method} ${url}`, async () => {
		watchlistGate.enabled = parameters.resource === 'watchlist';
		const { requests, output, error } = await run(parameters);
		assert.equal(error, undefined);
		assert.equal(requests.length, 1);
		const [request] = requests;
		assert.equal(request.method, method);
		assert.equal(request.baseURL, 'https://api.carsxe.com');
		assert.equal(request.url, url);
		assert.deepEqual(request.qs, { source: 'n8n', ...query });
		assert.deepEqual(request.body, body);
		assert.deepEqual(output, [{ json: { success: true }, pairedItem: { item: 0 } }]);
	});
}

test('invalid batch vehicles stop before the request', async () => {
	for (const vehicles of ['not json', '{}', '[]']) {
		const { requests, error } = await run({
			resource: 'collateralBatch',
			operation: 'collateralBatchSubmit',
			vehicles,
		});
		assert.match(errorText(error), /Vehicles must be a JSON array/);
		assert.equal(requests.length, 0);
	}
});

test('an ambiguous trim returns the trims to retry with', async () => {
	const body = { success: false, message: 'Ambiguous trim', trim_options: ['LE 4dr', 'LE AWD'] };
	const parameters = {
		resource: 'vehicle',
		operation: 'vehicleDimensions',
		lookupBy: 'ymmt',
		year: '2023',
		make: 'Toyota',
		model: 'Camry',
		trim: 'LE',
	};
	const reply = { statusCode: 409, body };
	const { output } = await run(parameters, { reply, continueOnFail: true });
	assert.equal(output[0].json.statusCode, 409);
	assert.deepEqual(output[0].json.fullResponse, body);
	const { error } = await run(parameters, { reply });
	assert.match(errorText(error), /Ambiguous trim/);
	assert.match(errorText(error), /LE AWD/);
});

test('VIN Watchlist is off by default', async () => {
	assert.doesNotMatch(JSON.stringify(new CarsXe().description), /watchlist/i);
	for (const [name, parameters] of watchlistOperations) {
		// n8n drops the operation of a resource that it does not know
		const hidden = await run(parameters);
		assert.ok(hidden.error, name);
		assert.equal(hidden.requests.length, 0, name);
		// A hand-edited workflow can pair the operation with a resource that is visible
		const { requests, error } = await run({ ...parameters, resource: 'vin' });
		assert.match(errorText(error), /VIN Watchlist is not available yet/, name);
		assert.equal(requests.length, 0, name);
	}
});

test('unregister needs the confirmation', async () => {
	watchlistGate.enabled = true;
	for (const confirmUnregister of [undefined, false, 'false', 'true']) {
		const { requests, error } = await run({
			resource: 'watchlist',
			operation: 'watchlistUnregister',
			vins: VIN,
			confirmUnregister,
		});
		assert.match(errorText(error), /Nothing was removed/);
		assert.equal(requests.length, 0);
	}
});

test('watchlist metadata must be a JSON object', async () => {
	watchlistGate.enabled = true;
	for (const metadata of ['', 'text', '[]', 'null']) {
		const { requests, error } = await run({
			resource: 'watchlist',
			operation: 'watchlistRegister',
			vins: VIN,
			events: ['recall_new'],
			webhookUrl: 'https://example.com/hook',
			additionalOptions: { metadata },
		});
		assert.match(errorText(error), /Metadata must be a JSON object/);
		assert.equal(requests.length, 0);
	}
});
