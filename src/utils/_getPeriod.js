/**
 * Configuration for date periods with priorities.
 * Higher priority values override lower ones.
 */
const DATE_PERIODS = [
	{
		name: 'Spring',
		priority: 1,
		check: (month) => month >= 3 && month <= 5
	},
	{
		name: 'Summer',
		priority: 1,
		check: (month) => month >= 6 && month <= 8
	},
	{
		name: 'Autumn',
		priority: 1,
		check: (month) => month >= 9 && month <= 11
	},
	{
		name: 'Winter',
		priority: 1,
		check: (month) => month === 12 || month === 1 || month === 2
	}
];

/**
 * Configuration for holiday windows kept separate from base seasons so
 * seasonal background preloading (`Entrance/<Season>.webp`) stays intact.
 */
const HOLIDAY_PERIODS = [
	{
		name: 'NewYear',
		check: (month, day) => (month === 12 && day >= 23) || (month === 1 && day <= 7)
	}
];

const HOLIDAY_OVERRIDE_KEY = 'SeveritiumHolidayOverride';

/**
 * Function to detect the current season period.
 *
 * @param {Date} [date] - Optional date to check (defaults to current date)
 * @returns {String} period name (season)
 */
export function _getPeriod(date = new Date()) {
	const month = date.getMonth() + 1;
	const day = date.getDate();

	const matches = DATE_PERIODS
		.filter(period => period.check(month, day, date))
		.sort((a, b) => b.priority - a.priority);

	return matches.length > 0 ? matches[0].name : 'Winter';
}

/**
 * Function to detect active holiday periods for a date.
 * Supports testing any holiday year-round via localStorage `SeveritiumHolidayOverride`
 * (e.g. `'NewYear'` or `'none'`).
 *
 * @param {Date} [date] - Optional date to check (defaults to current date)
 * @returns {String[]} active holiday names
 */
export function _getHolidays(date = new Date()) {
	try {
		const override = window.localStorage?.getItem(HOLIDAY_OVERRIDE_KEY);
		if (override) {
			const trimmed = override.trim();
			if (trimmed.toLowerCase() === 'none') return [];
			return trimmed.split(',').map(s => s.trim()).filter(Boolean);
		}
	} catch {}

	const month = date.getMonth() + 1;
	const day = date.getDate();

	return HOLIDAY_PERIODS
		.filter(holiday => holiday.check(month, day, date))
		.map(holiday => holiday.name);
}

/**
 * Check whether a specific holiday is active on a given date.
 *
 * @param {String} name - Holiday identifier (e.g. `'NewYear'`)
 * @param {Date} [date] - Optional date to check (defaults to current date)
 * @returns {Boolean}
 */
export function _isHoliday(name, date = new Date()) {
	return _getHolidays(date).includes(name);
}
