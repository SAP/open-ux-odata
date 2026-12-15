import { parseApply } from '../../../src/request/applyParser';
import { parseFilter } from '../../../src/request/filterParser';
import { parseSearch } from '../../../src/request/searchParser';

// The parse functions reuse a single chevrotain parser instance for performance.
// These tests ensure no state leaks between consecutive parse calls.
describe('Parser instance reuse', () => {
    let consoleErrorSpy: jest.SpyInstance;
    beforeEach(() => {
        consoleErrorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    });
    afterEach(() => {
        consoleErrorSpy.mockRestore();
    });

    test('$filter: consecutive calls return independent results', () => {
        const first = parseFilter("Country_Code eq 'FR'");
        const second = parseFilter('Price gt 10 and Stock lt 5');
        const firstAgain = parseFilter("Country_Code eq 'FR'");

        expect(first).toEqual(firstAgain);
        expect(first).not.toBe(firstAgain);
        expect(first?.expressions).toHaveLength(1);
        expect(second?.expressions).toHaveLength(2);
        expect(second?.expressions![1].identifier).toBe('Stock');
    });

    test('$filter: a parsing error does not affect the next call', () => {
        expect(() => parseFilter("Country_Code eq 'FR' and")).toThrow('Parsing errors detected');
        const afterError = parseFilter("Country_Code eq 'DE'");
        expect(afterError?.expressions![0].literal).toBe("'DE'");
    });

    test('$apply: consecutive calls return independent results', () => {
        const first = parseApply('groupby((Plant),aggregate(Amount with sum as Total))');
        const second = parseApply("filter(Plant eq 'P1')/top(5)");
        const firstAgain = parseApply('groupby((Plant),aggregate(Amount with sum as Total))');

        expect(first).toEqual(firstAgain);
        expect(first).not.toBe(firstAgain);
        expect(first).toHaveLength(1);
        expect(first![0].type).toBe('groupBy');
        expect(second).toHaveLength(2);
        expect(second!.map((transformation) => transformation.type)).toEqual(['filter', 'top']);
    });

    test('$apply: a parsing error does not affect the next call', () => {
        expect(() => parseApply('groupby((Plant)')).toThrow('Parsing errors detected');
        const afterError = parseApply('top(3)');
        expect(afterError).toEqual([{ type: 'top', topCount: 3 }]);
    });

    test('$search: consecutive calls return independent results', () => {
        const first = parseSearch('Hello World');
        const second = parseSearch('"Hello World"');
        const firstAgain = parseSearch('Hello World');

        expect(first).toEqual(['Hello', 'World']);
        expect(second).toEqual(['Hello World']);
        expect(firstAgain).toEqual(first);
        expect(firstAgain).not.toBe(first);
    });

    test('$search: a parsing error does not affect the next call', () => {
        expect(() => parseSearch('"Hello')).toThrow('Parsing errors detected');
        expect(parseSearch('World')).toEqual(['World']);
    });
});
