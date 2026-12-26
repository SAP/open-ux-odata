import CDSMetadataProvider from '@sap-ux/fe-mockserver-plugin-cds';
import { join } from 'path';
import Router from 'router';
import type { ServiceConfig } from '../../../src';
import { DataAccess } from '../../../src/data/dataAccess';
import { ODataMetadata } from '../../../src/data/metadata';
import { ServiceRegistry } from '../../../src/data/serviceRegistry';
import {
    FileBasedMockData,
    getPathOrPropertyPath,
    isPathExpression,
    isPropertyPathExpression
} from '../../../src/mockdata/fileBasedMockData';
import FileSystemLoader from '../../../src/plugins/fileSystemLoader';
let metadata!: ODataMetadata;
const baseUrl = '/sap/fe/mock';
describe('File Based Mock Data', () => {
    const fileLoader = new FileSystemLoader();
    const baseDir = join(__dirname, 'mockdata');
    const metadataProvider = new CDSMetadataProvider(fileLoader);
    let dataAccess: DataAccess;
    beforeAll(async () => {
        const edmx = await metadataProvider.loadMetadata(join(baseDir, 'service.cds'));
        metadata = await ODataMetadata.parse(edmx, baseUrl + '/$metadata');
        const app = new Router();
        const serviceRegistry = new ServiceRegistry(fileLoader, metadataProvider, app);
        dataAccess = new DataAccess(
            { mockdataPath: baseDir } as ServiceConfig,
            metadata,
            fileLoader,
            undefined,
            serviceRegistry
        );
    });
    it('can generate data', async () => {
        const mockData: any = [];
        mockData.__generateMockData = true;
        const fileBasedData = new FileBasedMockData(
            mockData,
            metadata.getEntityType('MyRootEntity')!,
            {} as any,
            'default'
        );
        const allEntries = await fileBasedData.getAllEntries({} as any);
        expect(allEntries[0].Value.length).toBeLessThan(5);
        expect(allEntries[0].complexComputedNotNullProperty.textDescription.length).toBeLessThan(6);
        const fileBasedData2 = new FileBasedMockData(
            mockData,
            metadata.getEntityType('MyMultiKeyEntity')!,
            {} as any,
            'default'
        );
        const allEntries2 = await fileBasedData2.getAllEntries({} as any);
        expect(allEntries2[0].Value.length).toBeLessThan(5);
        expect(allEntries2[0].StrKey.length).toBeLessThan(4);
        expect(allEntries2[0].MyValue).not.toBe(null);
        expect(allEntries2[0].MyValueNotNull.length).toBe(16);
        expect(allEntries2[1].StrKey.length).toBeLessThan(4);
        expect(allEntries2[2].StrKey.length).toBeLessThan(4);
        const mockData2: any = [];
        mockData2.__generateMockData = true;
        mockData2.__forceNullableValuesToNull = true;
        const fileBasedData3 = new FileBasedMockData(
            mockData2,
            metadata.getEntityType('MyMultiKeyEntity')!,
            {} as any,
            'default'
        );
        const allEntries3 = await fileBasedData3.getAllEntries({} as any);
        expect(allEntries3[0].Value).toBe(null);
        expect(allEntries3[0].StrKey.length).toBeLessThan(4);
        expect(allEntries3[0].MyValue).toBe(null);
        expect(allEntries3[0].MyValueNotNull.length).toBe(16);
        expect(allEntries3[1].StrKey.length).toBeLessThan(4);
        expect(allEntries3[2].StrKey.length).toBeLessThan(4);
    });
    it('can recognize propertyPaths', () => {
        expect(isPropertyPathExpression(undefined)).toBe(false);
        expect(isPropertyPathExpression({})).toBe(false);
        expect(isPropertyPathExpression({ type: 'PropertyPath' })).toBe(true);
    });
    it('can recognize paths', () => {
        expect(isPathExpression(undefined)).toBe(false);
        expect(isPathExpression({})).toBe(false);
        expect(isPathExpression({ type: 'Path' })).toBe(true);
    });

    it('can get either path or propertyPath', () => {
        expect(getPathOrPropertyPath(undefined)).toBe(undefined);
        expect(getPathOrPropertyPath({ type: 'Path', path: 'myPath' })).toBe('myPath');
        expect(getPathOrPropertyPath({ type: 'PropertyPath', value: 'myPropertyPath' })).toBe('myPropertyPath');
    });

    it('can find the source reference', () => {
        const mockData: any = [];
        mockData.__generateMockData = true;
        const myEntityType = metadata.getEntityType('MyRootEntity')!;
        const fileBasedData = new FileBasedMockData(mockData, myEntityType, {} as any, 'default');
        expect(() => {
            fileBasedData.getSourceReference({ ParentNavigationProperty: { value: 'myNavProp' } } as any);
        }).toThrowError();

        expect(
            fileBasedData.getSourceReference({
                ParentNavigationProperty: { value: 'myNavProp', $target: myEntityType.navigationProperties[0] }
            } as any)
        ).toBe('myNavProp_ID');
    });
    it('get hierarchy definition', () => {
        const mockData: any = [];
        mockData.__generateMockData = true;
        const myEntityType = metadata.getEntityType('MyRootEntity')!;
        myEntityType.annotations.Aggregation = {} as any;
        myEntityType.annotations.Hierarchy = {} as any;
        const fileBasedData = new FileBasedMockData(mockData, myEntityType, {} as any, 'default');
        myEntityType.annotations.Aggregation!['RecursiveHierarchy#MyFunHierarchy'] = {
            ParentNavigationProperty: { value: 'myNavProp', $target: myEntityType.navigationProperties[0] }
        } as any;
        myEntityType.annotations.Hierarchy!['RecursiveHierarchy#MyFunHierarchy'] = {} as any;
        const myObj = fileBasedData.getHierarchyDefinition('MyFunHierarchy');
        expect(myObj).toEqual({
            distanceFromRootProperty: '$$distanceFromRootProperty',
            drillStateProperty: '$$drillStateProperty',
            limitedDescendantCountProperty: '$$limitedDescendantCountProperty',
            matchedDescendantCountProperty: '$$matchedDescendantCountProperty',
            matchedProperty: '$$matchedProperty',
            sourceReference: 'myNavProp_ID'
        });
    });

    describe('OData V2 dates', () => {
        let v2Metadata!: ODataMetadata;
        const v2EntitySet = { isV4: () => false } as any;

        beforeAll(async () => {
            const v2Dir = join(__dirname, '..', 'v2', 'services', 'productSample');
            const edmx = await metadataProvider.loadMetadata(join(v2Dir, 'metadata.xml'));
            v2Metadata = await ODataMetadata.parse(edmx, baseUrl + '/$metadata');
        });

        it.each([
            ['Edm.DateTimeOffset', 'SEPMRA_C_PD_ProductType', 'StartingSaleDate'],
            ['Edm.DateTime', 'SEPMRA_C_PD_ProductSalesDataType', 'DeliveryCalendarDate']
        ])('keeps empty %s values and converts the others', async (type, entityTypeName, propertyName) => {
            const entityType = v2Metadata.getEntityType(entityTypeName)!;
            expect(entityType.entityProperties.by_name(propertyName)?.type).toBe(type);

            const values = [null, undefined, '', '/Date(1159660800000)/', '2006-10-01T00:00:00Z'];
            const mockData = values.map((value) => ({ [propertyName]: value }));
            const fileBasedData = new FileBasedMockData(mockData, entityType, v2EntitySet, 'default');

            const allEntries = await fileBasedData.getAllEntries({} as any);
            expect(allEntries.map((entry) => entry[propertyName])).toEqual([
                null,
                undefined,
                '',
                '/Date(1159660800000)/',
                '/Date(1159660800000)/'
            ]);
        });
    });
});
