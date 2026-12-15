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

    describe('cleanupHierarchies', () => {
        const propertyPath = (value: string) => ({ type: 'PropertyPath', value });
        const createEntityType = (withHierarchy: boolean): any => ({
            name: 'HierarchyEntity',
            keys: [{ name: 'ID' }],
            entityProperties: [],
            annotations: withHierarchy
                ? {
                      Aggregation: {
                          'RecursiveHierarchy#Tree': { qualifier: 'Tree' }
                      },
                      Hierarchy: {
                          'RecursiveHierarchy#Tree': {
                              DrillState: propertyPath('DrillState'),
                              DistanceFromRoot: propertyPath('Hierarchy/DistanceFromRoot'),
                              Matched: propertyPath('Matched')
                          }
                      }
                  }
                : {}
        });
        const mockDataEntitySet: any = { isV4: () => true };

        it('removes top-level and deep hierarchy properties and keeps the rest', async () => {
            const rows = [
                {
                    ID: '1',
                    Name: 'Root',
                    DrillState: 'expanded',
                    Matched: true,
                    Hierarchy: { DistanceFromRoot: 0, Other: 'keep' },
                    'Hierarchy/DistanceFromRoot': 0
                },
                { ID: '2', Name: 'Child', DrillState: 'leaf', Hierarchy: { DistanceFromRoot: 1 } }
            ];
            const fileBasedData = new FileBasedMockData(rows, createEntityType(true), mockDataEntitySet, 'default');
            const allEntries = await fileBasedData.getAllEntries({} as any);

            expect(allEntries).toEqual([
                { ID: '1', Name: 'Root', Hierarchy: { Other: 'keep' } },
                { ID: '2', Name: 'Child', Hierarchy: {} }
            ]);
        });

        it('does not fail when the parent of a deep hierarchy property is missing', async () => {
            const rows = [{ ID: '1', DrillState: 'leaf' }];
            const fileBasedData = new FileBasedMockData(rows, createEntityType(true), mockDataEntitySet, 'default');

            expect(await fileBasedData.getAllEntries({} as any)).toEqual([{ ID: '1' }]);
        });

        it('removes hierarchy properties added after construction on the next cleanup', async () => {
            const fileBasedData = new FileBasedMockData(
                [{ ID: '1', Hierarchy: {} }],
                createEntityType(true),
                mockDataEntitySet,
                'default'
            );
            const [row] = await fileBasedData.getAllEntries({} as any, true);
            row.DrillState = 'collapsed';
            row.Matched = false;
            row.Hierarchy.DistanceFromRoot = 3;

            fileBasedData.cleanupHierarchies();

            expect(await fileBasedData.getAllEntries({} as any)).toEqual([{ ID: '1', Hierarchy: {} }]);
        });

        it('leaves data untouched for entity types without a recursive hierarchy', async () => {
            const rows = [{ ID: '1', DrillState: 'expanded', Matched: true }];
            const fileBasedData = new FileBasedMockData(rows, createEntityType(false), mockDataEntitySet, 'default');

            fileBasedData.cleanupHierarchies();

            expect(await fileBasedData.getAllEntries({} as any)).toEqual(rows);
        });
    });
});
