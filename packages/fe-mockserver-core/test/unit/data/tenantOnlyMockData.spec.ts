import CDSMetadataProvider from '@sap-ux/fe-mockserver-plugin-cds';
import { join } from 'path';
import Router from 'router';
import type { ServiceConfig } from '../../../src';
import type { EntitySetInterface } from '../../../src/data/common';
import { DataAccess } from '../../../src/data/dataAccess';
import { MockDataEntitySet } from '../../../src/data/entitySets/entitySet';
import { ODataMetadata } from '../../../src/data/metadata';
import { ServiceRegistry } from '../../../src/data/serviceRegistry';
import FileSystemLoader from '../../../src/plugins/fileSystemLoader';
import ODataRequest from '../../../src/request/odataRequest';

let metadata!: ODataMetadata;
const baseUrl = '/sap/fe/mock';

describe('Tenant-Only Mock Data', () => {
    const fileLoader = new FileSystemLoader();
    const baseDir = join(__dirname, 'mockdata');
    const metadataProvider = new CDSMetadataProvider(fileLoader);
    let dataAccess: DataAccess;
    let tenantOnlyEntitySet: EntitySetInterface;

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
        tenantOnlyEntitySet = await dataAccess.getMockEntitySet('TenantOnlyEntity');
    });

    it('can load tenant-specific data when no base file exists', async () => {
        // Test tenant-100 (has TenantOnlyEntity-100.json)
        const request100 = new ODataRequest(
            {
                method: 'GET',
                url: '/TenantOnlyEntity',
                tenantId: 'tenant-100'
            },
            dataAccess
        );

        const mockData100 = (await tenantOnlyEntitySet.getMockData('tenant-100').getAllEntries(request100)) as any[];
        expect(mockData100).toHaveLength(2);
        expect(mockData100[0].name).toBe('Tenant 100 Entity 1');
        expect(mockData100[1].name).toBe('Tenant 100 Entity 2');
    });

    it('can load different tenant-specific data', async () => {
        // Test tenant-200 (has TenantOnlyEntity-200.json)
        const request200 = new ODataRequest(
            {
                method: 'GET',
                url: '/TenantOnlyEntity',
                tenantId: 'tenant-200'
            },
            dataAccess
        );

        const mockData200 = (await tenantOnlyEntitySet.getMockData('tenant-200').getAllEntries(request200)) as any[];
        expect(mockData200).toHaveLength(1);
        expect(mockData200[0].name).toBe('Tenant 200 Entity 3');
    });

    it.each(['tenant-/../MySecondEntity', 'tenant-/../../package', 'tenant-..\\MySecondEntity', 'tenant-\0'])(
        'rejects path separators and null bytes in tenant identifiers before file access: %s',
        (tenantId) => {
            const exists = jest.spyOn(fileLoader, 'existsSync');
            const load = jest.spyOn(fileLoader, 'loadFileSync');
            try {
                expect(() => tenantOnlyEntitySet.getMockData(tenantId)).toThrow('Invalid tenant identifier');
                expect(exists).not.toHaveBeenCalled();
                expect(load).not.toHaveBeenCalled();
            } finally {
                exists.mockRestore();
                load.mockRestore();
            }
        }
    );

    it('rejects invalid tenants before calling a contributor', async () => {
        const entity = await dataAccess.getMockEntitySet('MyRootEntity');
        const initialData = jest.spyOn((entity as any)._rootMockDataFn, 'getInitialDataSet');
        try {
            expect(() => entity.getMockData('tenant-/../MySecondEntity')).toThrow('Invalid tenant identifier');
            expect(initialData).not.toHaveBeenCalled();
        } finally {
            initialData.mockRestore();
        }
    });

    it('rejects invalid tenants when the JSON loader is called directly', async () => {
        const contributor = (await MockDataEntitySet.read(
            baseDir,
            'TenantOnlyEntity',
            false,
            false,
            false,
            dataAccess
        )) as any;
        const exists = jest.spyOn(fileLoader, 'existsSync');
        try {
            expect(() => contributor.getInitialDataSet('tenant-/../MySecondEntity')).toThrow(
                'Invalid tenant identifier'
            );
            expect(exists).not.toHaveBeenCalled();
        } finally {
            exists.mockRestore();
        }
    });

    it('rejects invalid tenants before calling action handlers', async () => {
        const performAction = jest.spyOn(dataAccess, 'performAction');
        try {
            const request = new ODataRequest(
                { method: 'POST', url: '/MyRootEntity', tenantId: 'tenant-/../MySecondEntity' },
                dataAccess
            );
            await request.handleRequest();
            expect(request.statusCode).toBe(400);
            expect(performAction).not.toHaveBeenCalled();
        } finally {
            performAction.mockRestore();
        }
    });

    it('returns empty array for tenant without specific file', async () => {
        // Test tenant-999 (no TenantOnlyEntity-999.json file exists)
        const request999 = new ODataRequest(
            {
                method: 'GET',
                url: '/TenantOnlyEntity',
                tenantId: 'tenant-999'
            },
            dataAccess
        );

        const mockData999 = (await tenantOnlyEntitySet.getMockData('tenant-999').getAllEntries(request999)) as any[];
        expect(mockData999).toHaveLength(0);
    });

    it('returns empty array for default tenant when no base file exists', async () => {
        // Test default tenant (no TenantOnlyEntity.json base file exists)
        const requestDefault = new ODataRequest(
            {
                method: 'GET',
                url: '/TenantOnlyEntity',
                tenantId: 'tenant-default'
            },
            dataAccess
        );

        const mockDataDefault = (await tenantOnlyEntitySet
            .getMockData('tenant-default')
            .getAllEntries(requestDefault)) as any[];
        expect(mockDataDefault).toHaveLength(0);
    });
});
