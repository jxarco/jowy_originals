import { LX } from 'lexgui';
import { Data } from '../data.js';
import { Constants, PLATFORM_TRANSPORT_COST_PCT } from '../constants.js';
import * as Utils from '../utils.js';

export class BaseApp
{
    static SKU_ATTR = 'SKU del vendedor';
    static REF_ATTR = 'Referencia';
    static OLD_SKU_ATTR = 'SKU del vendedor_OLD';
    static PAIS_ATTR = 'País';
    static ORDER_ATTR = 'Número del pedido';
    static ART_ID_ATTR = 'ID del artículo';
    static ART_NAME_ATTR = 'Nombre del producto';
    static CLIENT_NAME_ATTR = 'Nombre de usuario completo';
    static CP_ATTR = 'Código Postal';
    static PHONE_ATTR = 'Número de Teléfono';
    static STREET_ATTR = 'Dirección';
    static CITY_ATTR = 'Ciudad';
    static EMAIL_ATTR = 'Correo electrónico de usuario';
    static PACK_U_ATTR = 'Pack Units';
    static TRANS_ATTR = 'Transport';

    constructor( core, tool )
    {
        this.tool = tool;
        this.area = new LX.Area( { skipAppend: true, className: 'hidden' } );
        this.core = core;
        this.core.apps[tool] = this; // auto-register in core
        this.core.area.attach( this.area );

        const date = new Date();
        this.currentDate = `${date.getDate()}/${date.getMonth() + 1}/${date.getFullYear()}`;
        this.albNumber = -1;
        this.countries = [];

        this._trackingSyncErrors = [];
        this._packUnits = {};
        this._onParseData = null;
        this._onParseAlbaranData = null;
        this._onParseRowData = null;
    }

    open( params )
    {
        this.core.setHeaderTitle( `${this.title}.`, this.subtitle, this.icon );
        this.area.root.classList.toggle( 'hidden', false );
        return this.tool;
    }

    close()
    {
    }

    hide()
    {
        this.area.root.classList.toggle( 'hidden', true );
    }

    clear()
    {
        this._trackingSyncErrors = [];
        this._packUnits = {};

        delete this.lastOrdersData;
        delete this.lastStockTableData;
        this.currentTabName = 'Pedidos';

        if ( this.exportLabelsButton ) Utils.toggleButtonDisabled( this.exportLabelsButton, true );
        if ( this.exportTrackingsButton ) Utils.toggleButtonDisabled( this.exportTrackingsButton, true );
        if ( this.exportButton ) Utils.toggleButtonDisabled( this.exportButton, true );
        if ( this.copyStockButton ) Utils.toggleButtonDisabled( this.copyStockButton, true );
    }

    onTabSelect( tabName )
    {
        this.currentTabName = tabName;
        if ( this.copyStockButton )
        {
            const enable = ( tabName === 'Listado Stock' && this.lastStockTableData && this.lastStockTableData.length );
            Utils.toggleButtonDisabled( this.copyStockButton, !enable );
        }
    }

    copyStockToClipboard()
    {
        if ( !this.lastStockTableData || !this.lastStockTableData.length )
        {
            LX.toast( 'Aviso', '⚠️ No hay datos de stock para copiar.', { position: 'top-center' } );
            return;
        }

        // Format to TSV (Tab Separated Values)
        const rows = this.lastStockTableData.map( ( row ) => {
            const cleanRow = row.map( ( val ) => {
                // If the value has html tags, strip them
                if ( typeof val === 'string' && val.includes( '<' ) )
                {
                    return LX.stripTags( val );
                }
                return val;
            } );

            return [
                cleanRow[0],          // 1. FECHA (already in column 0)
                cleanRow[1],          // 2. REF (SKU, in column 1)
                '?',                  // 3. DESCRIPCION
                cleanRow[2],          // 4. UNIDADES (Units, in column 2)
                cleanRow[3],          // 5. TRANSPORTE (Transport, in column 3)
                cleanRow[4],          // 6. PLATAFORMA (Platform, in column 4)
                cleanRow[5],          // 7. PAIS (Country, in column 5)
                cleanRow[6]           // 8. OBSERVACIONES (Observations, in column 6)
            ].join( '\t' );
        } );

        const tsv = rows.join( '\n' );

        navigator.clipboard.writeText( tsv ).then( () => {
            LX.toast( 'Hecho!', '✅ Listado de Stock copiado al portapapeles.', { timeout: 5000, position: 'top-center' } );
        } ).catch( ( err ) => {
            console.error( 'Error copying text: ', err );
            LX.toast( 'Error', '❌ No se pudo copiar el listado.', { timeout: -1, position: 'top-center' } );
        } );
    }

    getPackUnits( sku )
    {
        return this._packUnits[sku] ?? 1;
    }

    getCarrierCode()
    {
        return this.carrierCode;
    }

    openData( data )
    {
        console.warn( "[openData] not implemented for this app" );
    }

    parseData( data, ATTR_PARAMS )
    {
        const { SKU_ATTR, OLD_SKU_ATTR, ORDER_ATTR, PAIS_ATTR, CP_ATTR, PHONE_ATTR, PVP_ATTR, EMAIL_ATTR } = ATTR_PARAMS;

        if( this._onParseData )
        {
            data = this._onParseData( data, true );
        }

        // Map SKUs and Country once on load data
        data.forEach( ( r ) => {
            const ogSku = r[SKU_ATTR];
            if ( !ogSku || ogSku === '' ) LX.toast( 'Aviso!', `⚠️ Falta SKU para el pedido ${r[ORDER_ATTR]}.`, { timeout: -1, position: 'top-center' } );
            else
            {
                r[OLD_SKU_ATTR] = ogSku; // Store old sku in case it's necessary
                const skuData = this.core.mapSku( ogSku );
                r[SKU_ATTR] = skuData.sku; // replace with new sku
                this._packUnits[ogSku] = skuData.quantity; // save pack quantity
                r[BaseApp.PACK_U_ATTR] = skuData.quantity; // store also in row
            }
            const ogCountry = r[PAIS_ATTR] || r[BaseApp.PAIS_ATTR];
            r[PAIS_ATTR] = this.core.mapCountry( ogCountry );
            const ogZipCode = r[CP_ATTR];
            r[CP_ATTR] = this.core.mapZipCode( ogZipCode );
            const ogPhone = r[PHONE_ATTR];
            if( ogPhone )
            {
                r[PHONE_ATTR] = ogPhone.replace( /[()]/g, '' );
                // Remove +34 spain prefix
                r[PHONE_ATTR] = r[PHONE_ATTR].replace( /^\+34/, '' );
                // Add +351 portugal prefix if country is Portugal and phone doesn't start with 351 and is less than 12 characters (local number has 9 digits, so with +351 it will be 12)
                if( r[PAIS_ATTR] === 'PORTUGAL' && !r[PHONE_ATTR].startsWith( '351' ) && r[PHONE_ATTR].length < 12 )
                    r[PHONE_ATTR] = `351${r[PHONE_ATTR]}`;
            }
            const ogPVP = r[PVP_ATTR];
            if( ogPVP )
            {
                r[PVP_ATTR] = ogPVP.constructor === String ?
                    ogPVP.replace( '€', '' ).replace( ',', '.' ).trim() : ogPVP;
            }

            const ogEmail = r[EMAIL_ATTR];
            if( !ogEmail || ogEmail === '' )
            {
                r[EMAIL_ATTR] = 'jowycomercial@gmail.com';
            }

            if( this._onParseRowData )
            {
                this._onParseRowData( r );
            }
        } );

        // Sort by ref once
        data = data.sort( ( a, b ) => {
            const sku_a = a[SKU_ATTR] ?? '?';
            const sku_b = b[SKU_ATTR] ?? '?';
            return sku_a.localeCompare( sku_b );
        } );

        console.log( this.title, data );

        return data;
    }

    getOrdersListTable( data, columnData, options = {} )
    {
        const tableData = data.map( ( row ) => {
            const lRow = [];
            for ( let c of columnData )
            {
                const ogColName = c[0];
                if ( ogColName.includes( '+' ) )
                {
                    const tks = ogColName.split( '+' );
                    lRow.push( `${row[tks[0]]}${row[tks[1]] ? ` ${row[tks[1]]}` : ''}` );
                }
                else
                {
                    const fn = c[2] ?? ( ( str ) => str );
                    const val = fn( row[ogColName] ?? '?', row, this );
                    lRow.push( val );
                }
            }
            return lRow;
        } );

        const suffix = tableData.length > 1 ? 's' : '';
        this.core.setHeaderTitle( `${this.title}: <i>${tableData.length} pedido${suffix} cargado${suffix}</i>`, this.subtitle, this.icon );

        const tableWidget = new LX.Table( null, {
            head: columnData.map( ( c ) => c[1] ?? c[0] ),
            body: tableData
        }, {
            selectable: true,
            toggleColumns: true,
            centered: [ BaseApp.ORDER_ATTR, BaseApp.SKU_ATTR, BaseApp.OLD_SKU_ATTR, ...( options.centered ?? [] ) ],
            filter: BaseApp.SKU_ATTR,
            customFilters: [
                { name: BaseApp.PAIS_ATTR, options: this.countries }
            ],
            xhiddenColumns: [ BaseApp.ART_ID_ATTR, BaseApp.CP_ATTR, 'Provincia', BaseApp.STREET_ATTR,
                BaseApp.PHONE_ATTR, BaseApp.EMAIL_ATTR, ...( options.hiddenColumns ?? [] ) ]
        } );

        this.lastOrdersData = data;

        return tableWidget;
    }

    getStockListTable( data, columnData, ORDER_ATTR )
    {
        const d = new Date();
        const day = String( d.getDate() ).padStart( 2, '0' );
        const month = String( d.getMonth() + 1 ).padStart( 2, '0' );
        const year = d.getFullYear();
        const formattedDate = `${day}/${month}/${year}`;

        // Prepend FECHA column
        columnData = [
            [ 'Fecha', 'FECHA', () => formattedDate ],
            ...columnData
        ];

        data = LX.deepCopy( data );

        const orderNumbers = new Map();

        // Create table data from the list
        let rows = data.map( ( row, index ) => {
            const lRow = [];
            for ( let c of columnData )
            {
                let colName = c[0];

                if ( colName === ORDER_ATTR )
                {
                    const orderNumber = row[colName];

                    if ( orderNumbers.has( orderNumber ) )
                    {
                        const val = orderNumbers.get( orderNumber );
                        orderNumbers.set( orderNumber, [ ...val, index ] );
                    }
                    else
                    {
                        orderNumbers.set( orderNumber, [ index ] );
                    }
                }

                const fn = c[2] ?? ( ( str ) => str );
                lRow.push( fn( row[colName] ?? '', row ) ?? '' );
            }
            return lRow;
        } );

        // Remove unnecessary 'NUMERO PEDIDO', used only to combine
        columnData = columnData.slice( 0, -1 );
        const headData = columnData.map( ( c ) => c[1] ?? c[0] );

        const multipleItemsOrderNames = Array.from( orderNumbers.values() ).filter( ( v ) => v.length > 1 );
        const skuIdx = headData.indexOf( BaseApp.SKU_ATTR );
        const unidadesIdx = headData.indexOf( 'Unidades' );
        const paisIdx = headData.indexOf( BaseApp.PAIS_ATTR );
        const observacionesIdx = headData.indexOf( 'Observaciones' );

        for ( const repeats of multipleItemsOrderNames )
        {
            const finalIndex = repeats[0];
            const finalRow = rows[finalIndex];
            const finalQuantity = finalRow[unidadesIdx];
            const rest = repeats.slice( 1 );
            const trail = rest.reduce( ( p, c ) => {
                const q = rows[c][unidadesIdx]; // Get quantity
                return p + ` + ${rows[c][skuIdx]}${q > 1 ? ` x ${q}` : ''}`;
            }, finalQuantity > 1 ? ` x ${finalQuantity}` : '' );
            rest.forEach( ( r ) => {
                rows[r] = undefined;
            } );
            finalRow[skuIdx] += trail;
            finalRow[unidadesIdx] = 1; // Set always 1 UNIT for multiple item orders
            finalRow[observacionesIdx] = 'Mismo pedido';
        }

        const tableData = [];
        const skus = {};

        for ( let row of rows )
        {
            if ( row === undefined ) continue;

            let sku = `${row[skuIdx]}_${row[paisIdx]}`; // SKU _ País

            // if sku starts with 'JW-T60', never combine with others, so we must
            // add a unique identifier in the sku
            sku += sku.includes( 'JW-T60' ) ? `_${LX.guidGenerator()}` : '';

            // Delete order num
            row.splice( row.length - 1, 1 );

            // If same order or more than 1 unit, do not merge items
            const q = row[unidadesIdx];
            if ( q > 1 )
            {
                row[observacionesIdx] = 'Mismo pedido';
                tableData.push( row );
                continue;
            }

            if ( !skus[sku] )
            {
                skus[sku] = [ tableData.length ];
                tableData.push( row );
            }
            else
            {
                const idx = skus[sku][0]; // 0 here is to access the list index, not an attribute
                tableData[idx][unidadesIdx] += row[unidadesIdx]; // Add quantity (ALREDY WITH PACK UNIT FACTOR)
            }
        }

        const tableWidget = new LX.Table( null, {
            head: headData,
            body: tableData
        }, {
            selectable: true,
            sortColumns: false,
            toggleColumns: true,
            centered: true,
            columnActions: [
                {
                    icon: 'Copy',
                    name: 'Copiar',
                    callback: ( colData ) => {
                        if ( !colData?.length )
                        {
                            return;
                        }
                        const tsv = colData.map( ( r ) => r.join( '\t' ) ).join( '\n' );
                        navigator.clipboard.writeText( tsv ).then( () => {
                            LX.toast( 'Hecho!', '✅ Columna copiada al portapapeles.', { timeout: 5000, position: 'top-center' } );
                        } ).catch( ( err ) => {
                            console.error( 'Error copying text: ', err );
                            LX.toast( 'Error', '❌ No se pudo copiar la columna.', { timeout: -1, position: 'top-center' } );
                        } );
                    }
                }
            ],
            filter: BaseApp.SKU_ATTR,
            customFilters: [
                { name: BaseApp.PAIS_ATTR, options: this.countries }
            ]
        } );

        this.lastStockTableData = tableData;

        return tableWidget;
    }

    getTrackingListTable( data, tData, columnData, options = {} )
    {
        this._trackingSyncErrors = [];

        // Create table data from the list
        const tableData = data.map( ( row ) => {
            const lRow = [];
            for ( let c of columnData )
            {
                const ogColName = c[0];
                if ( ogColName.includes( '+' ) )
                {
                    const tks = ogColName.split( '+' );
                    lRow.push( `${row[tks[0]]}${row[tks[1]] ? ` ${row[tks[1]]}` : ''}` );
                }
                else
                {
                    const fn = c[2] ?? ( ( str ) => str );
                    const val = fn( row[ogColName] ?? '?', row, tData, this );
                    lRow.push( val );
                }
            }
            return lRow;
        } );

        const tableWidget = new LX.Table( null, {
            head: columnData.map( c => c[1] ?? c[0] ),
            body: tableData
        }, {
            selectable: true,
            toggleColumns: true,
            centered: options.centered,
            filter: options.filter,
            hiddenColumns: options.hiddenColumns
        } );

        this.lastSeurTrackingsColumnData = tableWidget.data.head;
        this.lastShownSeurTrackingsData = tableWidget.data.body;

        return tableWidget;
    }

    showAlbaranRelatedInfo( data, ATTR_PARAMS, external )
    {
        const { SKU_ATTR, OLD_SKU_ATTR, ORDER_ATTR, PAIS_ATTR, CP_ATTR, PHONE_ATTR, PVP_ATTR, ORDER_DATE_ATTR, QNT_ATTR } = ATTR_PARAMS;

        Utils.clearArea( this.albaranArea );

        data = data ?? this.lastOrdersData;

        if( this._onParseAlbaranData )
        {
            data = this._onParseAlbaranData( data, external ?? true );
        }
        else if( this._onParseData )
        {
            data = this._onParseData( data, external ?? true );
        }

        // Map SKUs and Country once on load data
        data.forEach( ( r ) => {
            const ogSku = r[SKU_ATTR];
            if ( !ogSku || ogSku === '' ) LX.toast( 'Aviso!', `⚠️ Falta SKU para el pedido ${r[ORDER_ATTR]}.`, { timeout: -1, position: 'top-center' } );
            else
            {
                r[OLD_SKU_ATTR] = ogSku; // Store old sku in case it's necessary
                const skuData = this.core.mapSku( ogSku );
                r[SKU_ATTR] = skuData.sku; // replace with new sku
                this._packUnits[ogSku] = skuData.quantity; // save pack quantity
                r[BaseApp.PACK_U_ATTR] = skuData.quantity; // store also in row
            }
            const ogCountry = r[PAIS_ATTR] || r[BaseApp.PAIS_ATTR];
            r[PAIS_ATTR] = this.core.mapCountry( ogCountry );
            const ogZipCode = r[CP_ATTR];
            r[CP_ATTR] = this.core.mapZipCode( ogZipCode );
            const ogPhone = r[PHONE_ATTR];
            if( ogPhone )
            {
                r[PHONE_ATTR] = ogPhone.replace( /[()]/g, '' );
            }
            const ogPVP = r[PVP_ATTR];
            if( ogPVP )
            {
                r[PVP_ATTR] = ogPVP.constructor === String ?
                    ogPVP.replace( '€', '' ).replace( ',', '.' ).trim() : ogPVP;
            }

            if( this._onParseRowData )
            {
                this._onParseRowData( r );
            }
        } );

        // Sort by ref once
        data = data.sort( ( a, b ) => {
            const sku_a = a[SKU_ATTR] ?? '?';
            const sku_b = b[SKU_ATTR] ?? '?';
            return sku_a.localeCompare( sku_b );
        } );

        const getPriceWithoutIVA = ( row ) => {
            let country = row[PAIS_ATTR];
            const iva = this.core.countryIVA[country];
            if ( !iva ) LX.toast( 'Aviso!', `⚠️ Falta IVA para el país ${country}: Using 21%.`, { timeout: -1, position: 'top-center' } );
            // Temu: la columna ya es el total de la línea sin IVA (no se multiplica ni se divide)
            if ( this.pvpIsLineTotalWithoutIVA ) return LX.round( parseFloat( row[PVP_ATTR] ) );
            const qnt = parseInt( row[QNT_ATTR] );
            const priceWithoutIVA = qnt * parseFloat( row[PVP_ATTR] ) / ( iva ?? 1.21 );
            return LX.round( priceWithoutIVA );
        };

        // Total de la línea con IVA
        const getLinePVP = ( row ) => {
            if ( this.pvpIsLineTotalWithoutIVA )
            {
                const iva = this.core.countryIVA[row[PAIS_ATTR]] ?? 1.21;
                return parseFloat( row[PVP_ATTR] ) * iva;
            }
            const qnt = parseInt( row[QNT_ATTR] );
            return qnt * parseFloat( row[PVP_ATTR] );
        };

        const totalIncome = this.countries.reduce( ( o, c ) => {
            o[c] = LX.round( data.reduce( ( acc, row ) => {
                if ( row[PAIS_ATTR] !== c ) return acc;
                return acc + getLinePVP( row );
            }, 0 ) );
            return o;
        }, {} );

        // console.log(data);

        const tmpArea = new LX.Area( { className: 'w-full h-full p-0 m-0', skipAppend: true } );
        this.albaranArea.attach( tmpArea );

        // Create utility buttons
        const subUtilsPanel = new LX.Panel( { height: 'auto', className: Constants.UTILITY_BUTTONS_PANEL_CLASSNAME } );
        subUtilsPanel.sameLine();
        Utils.addUtilityButton( subUtilsPanel, 'ExportIVAButton', 'Euro', 'Exportar IVA', () => this.exportIVA() );
        Utils.addUtilityButton( subUtilsPanel, 'ExportAlbaranesButton', 'FileArchive', 'Exportar Albaranes', () => this.exportAlbaranes() );
        const exportOptionsButton = Utils.addUtilityButton( subUtilsPanel, 'ExportOptionsButton', 'EllipsisVertical', 'Más opciones', () => {
            LX.addDropdownMenu( exportOptionsButton.root, [
                {
                    name: 'Exportar LAL',
                    icon: 'List',
                    submenu: this.countries.map( ( c ) => {
                        return { name: c, callback: () => this.exportLAL( c ) };
                    } )
                },
                null,
                {
                    name: 'Exportar ALB',
                    icon: 'File',
                    submenu: this.countries.map( ( c ) => {
                        return { name: c, callback: () => this.exportALB( c ) };
                    } )
                }
            ], { side: 'bottom', align: 'start' } );
        } );
        subUtilsPanel.endLine();
        tmpArea.attach( subUtilsPanel.root );

        const selectedTab = this.fiscalTabs?.selected;

        this.fiscalTabs = tmpArea.addTabs( { parentClass: 'p-4', sizes: [ 'auto', 'auto' ], contentClass: 'p-0' } );
        subUtilsPanel.attach( this.fiscalTabs.root ); // Move up into the panel section

        const weekN = Utils.getWeekNumber( Utils.convertDateDMYtoMDY( this.currentDate ) );
        const currentYear = this.currentDate.split( '/' )[2];

        // IVA
        {
            const IVAContainer = LX.makeContainer( [ null, 'auto' ], Constants.TAB_CONTAINER_CLASSNAME.replace( 'rounded-lg', '' ) );
            this.fiscalTabs.add( 'IVA', IVAContainer, { selected: ( selectedTab === 'IVA' || !this.fiscalTabs ) } );

            const IVA_COLS = [
                [ PAIS_ATTR, 'PAÍS' ],
                [ ORDER_ATTR, 'NÚMERO PEDIDO' ],
                [ ORDER_DATE_ATTR, 'FECHA PEDIDO' ],
                [ SKU_ATTR, 'REF' ],
                [ 'CANTIDAD', null, ( str, row ) => {
                    const oldSku = row[OLD_SKU_ATTR];
                    const qnt = parseInt( row[QNT_ATTR] );
                    return qnt * this.getPackUnits( oldSku );
                } ],
                [ 'PRECIO SIN IVA', null, ( str, row ) => getPriceWithoutIVA( row ) ],
                [ 'IVA', null, ( str, row ) => {
                    const priceWithoutIVA = getPriceWithoutIVA( row );
                    const totalIva = getLinePVP( row ) - priceWithoutIVA;
                    return LX.round( totalIva );
                } ],
                [ PVP_ATTR, 'PVP', ( str, row ) => {
                    return LX.round( getLinePVP( row ) );
                } ]
            ];

            // Create table data from the list
            const tableData = data.map( ( row ) => {
                const lRow = [];
                for ( let c of IVA_COLS )
                {
                    const ogColName = c[0];
                    const fn = c[2] ?? ( ( str ) => str );
                    lRow.push( fn( row[ogColName] ?? '?', row ) );
                }
                return lRow;
            } );

            const tableWidget = new LX.Table( null, {
                head: IVA_COLS.map( ( c ) => {
                    return c[1] ?? c[0];
                } ),
                body: tableData
            }, {
                selectable: false,
                sortable: false,
                toggleColumns: true,
                centered: [ 'CANTIDAD', 'PRECIO SIN IVA', 'IVA', 'PVP' ],
                filter: 'NÚMERO PEDIDO',
                customFilters: [
                    { name: 'PAÍS', options: this.countries }
                ]
            } );

            IVAContainer.appendChild( tableWidget.root );

            this.lastIVAColumnData = tableWidget.data.head;
            this.lastShownIVAData = tableWidget.data.body;
        }

        // LAL
        {
            const LALContainer = LX.makeContainer( [ null, 'auto' ], Constants.TAB_CONTAINER_CLASSNAME.replace( 'rounded-lg', '' ) );
            this.fiscalTabs.add( 'LAL', LALContainer, { selected: ( selectedTab === 'LAL' ) } );

            const getProductPrice = ( row ) => {
                const total = parseFloat( row['Total'] );
                const productPrice = total / row['Cantidad'];
                return LX.round( productPrice );
            };

            this.LAL_COLS = [
                [ 'País' ],
                [ 'Serie', null, () => '1' ], // 'A',
                [ 'Número', null, () => -1 ], // 'B',   -> fixed on export
                [ 'Posición', null, () => -1 ], // 'C', -> fixed on export
                [ 'Artículo' ], // 'D',
                [ 'Descripción' ], // 'E',
                [ 'Cantidad' ], // 'F',
                [ '' ], // 'G',
                [ '' ], // 'H',
                [ '' ], // 'I',
                [ 'Precio', null, ( str, row ) => getProductPrice( row ) ], // 'J',
                [ 'Base', null, ( str, row ) => {
                    return LX.round( row['Total'] );
                } ], // 'K',
                [ 'T', null, () => 0 ], // 'L',
                [ '' ], // 'M',
                [ '' ], // 'N',
                [ '' ], // 'O',
                [ '' ], // 'P',
                [ '' ], // 'Q',
                [ '' ], // 'R',
                [ '' ], // 'S',
                [ '' ], // 'T',
                [ '' ], // 'U',
                [ '' ], // 'V',
                [ '' ], // 'W',
                [ '' ], // 'X',
                [ '' ], // 'Y',
                [ 'I', null, () => 0 ], // 'Z',
                [ '' ], // 'AA'
                [ '' ], // 'AB'
                [ '' ], // 'AC'
                [ '' ], // 'AD'
                [ '' ], // 'AE'
                [ 'Total', null, ( str ) => {
                    return LX.round( str );
                } ], // 'AF'
                [ 'Cantidad', 'CantidadR' ] // 'AG'
            ];

            const skuMap = {};
            const totalTransportPerComp = {};

            data.forEach( ( row ) => {
                const sku = row[SKU_ATTR];
                const oldSku = row[OLD_SKU_ATTR];
                const country = row[PAIS_ATTR];
                const skus = this.core.getIndividualSkusPerPack( sku );
                // console.log(skus);
                let prcPriceCheck = 0;
                skus.forEach( ( skuObj ) => {
                    const itemSku = skuObj.sku;
                    const totalQuantity = parseInt( row[QNT_ATTR] ) * this.getPackUnits( oldSku );
                    const skuPctPrice = skuObj.price;
                    prcPriceCheck += skuPctPrice;
                    const priceWithoutIVA = getPriceWithoutIVA( row ) * skuPctPrice;
                    const transportLabel = `${Utils.removeWhiteSpaces( this.title )}_${country}`;
                    const transportPrice = PLATFORM_TRANSPORT_COST_PCT[transportLabel] ?? 1e10;
                    const totalProductTransport = priceWithoutIVA * transportPrice * skuPctPrice;
                    const productTotal = priceWithoutIVA - totalProductTransport;

                    let skuIdx = `${itemSku}_${country}`;
                    if ( !skuMap[skuIdx] )
                    {
                        const product = Data.sku[itemSku];
                        skuMap[skuIdx] = {
                            'Artículo': itemSku,
                            'Descripción': product?.['DESCRIPCIÓN'] ?? '',
                            'Cantidad': totalQuantity,
                            'Total': productTotal,
                            'País': country
                        };
                    }
                    else
                    {
                        const product = skuMap[skuIdx];
                        product['Cantidad'] += totalQuantity;
                        product['Total'] += productTotal;
                    }

                    // Update transport total per country
                    const prefix = itemSku.substring( 0, itemSku.indexOf( '-' ) );
                    const tCompIdx = `${prefix}_${country}`;
                    if ( !totalTransportPerComp[tCompIdx] ) totalTransportPerComp[tCompIdx] = 0;
                    totalTransportPerComp[tCompIdx] += totalProductTransport;
                } );

                if( prcPriceCheck !== 1.0 )
                {
                    LX.toast( 'Error', '❌ Han ocurrido problemas calculando el Total bruto..', { timeout: -1, position: 'top-center' } );
                    throw( 'prcPriceCheck not 1.0, bad sku price division ' );
                }
            } );

            // Create table data from the list
            let modifiedData = Object.values( skuMap );

            const totalIncomeNetPlusIVA = {};

            this.countries.forEach( ( c ) => {
                modifiedData.push(
                    { 'Artículo': 'P01', 'Descripción': 'Transporte Jowy', 'Cantidad': 1, 'Total': totalTransportPerComp[`JW_${c}`] ?? 0, 'País': c },
                    { 'Artículo': 'P02', 'Descripción': 'Transporte HxG', 'Cantidad': 1, 'Total': totalTransportPerComp[`HG_${c}`] ?? 0, 'País': c },
                    { 'Artículo': 'P03', 'Descripción': 'Transporte Fucklook', 'Cantidad': 1, 'Total': totalTransportPerComp[`FL_${c}`] ?? 0, 'País': c },
                    { 'Artículo': 'P04', 'Descripción': 'Transporte Bathby', 'Cantidad': 1, 'Total': totalTransportPerComp[`BY_${c}`] ?? 0, 'País': c }
                );

                totalIncomeNetPlusIVA[c] = LX.round( modifiedData.reduce( ( acc, row ) => {
                    if ( row['País'] !== c ) return acc;
                    return acc + parseFloat( row['Total'] );
                }, 0 ) * this.core.countryIVA[c] );

                const lastTransportRow = modifiedData.at( -1 );
                const incomeDiff = totalIncome[c] - totalIncomeNetPlusIVA[c];
                lastTransportRow['Total'] = LX.round( lastTransportRow['Total'] + incomeDiff );
            } );

            // Remove rows with total = 0 (e.g. transports not used, etc)
            modifiedData = modifiedData.filter( ( d ) => d['Total'] > 0 );

            // Process with COL info
            const tableData = modifiedData.map( ( row ) => {
                const lRow = [];
                for ( let c of this.LAL_COLS )
                {
                    const ogColName = c[0];
                    if ( ogColName === '' ) continue;
                    const fn = c[2] ?? ( ( str ) => str );
                    lRow.push( fn( row[ogColName] ?? '?', row ) );
                }
                return lRow;
            } );

            const tableWidget = new LX.Table( null, {
                head: this.LAL_COLS.map( c => c[1] ?? c[0] ).filter( ( v ) => v !== '' ),
                body: tableData
            }, {
                selectable: false,
                toggleColumns: true,
                centered: [ 'Serie', 'Posición', 'Número', 'Cantidad', 'Precio', 'Base', 'T', 'I', 'Total', 'CantidadR' ],
                filter: 'Artículo',
                hiddenColumns: [ 'Serie', 'Posición', 'Número' ]
            } );

            LALContainer.appendChild( tableWidget.root );

            // Add data labels
            subUtilsPanel.sameLine();
            subUtilsPanel.addText( 'NÚMERO ALBARÁN', this.albNumber, ( v ) => this.albNumber = parseFloat( v ), { placeholder: '# Albarán', nameWidth: 'fit-content', className: '[&_input]:px-4!',
                fit: true, skipReset: true } );
            subUtilsPanel.addDate( 'FECHA CREACIÓN', this.currentDate, ( v ) => {
                this.currentDate = v;
                LX.doAsync( () => this.showAlbaranRelatedInfo( data, ATTR_PARAMS, false ) );
            }, { nameWidth: 'fit-content' } );
            const popoverButton = subUtilsPanel.addButton( null, 'Ver Ingresos', () => {
                const incomeArea = new LX.Area( { width: `${Math.max( 6 * this.countries.length, 16 )}rem`, skipAppend: true } );
                const tabs = incomeArea.addTabs( { fit: true } );
                this.countries.forEach( ( c ) => {
                    const p = new LX.Panel();
                    p.addText( 'Total brutos', totalIncome[c] + ' €', null, { nameWidth: '50%', disabled: true, className: '[&_input]:px-4!', fit: true } );
                    p.addText( 'Total neto + IVA', totalIncomeNetPlusIVA[c] + ' €', null, { nameWidth: '50%', disabled: true, className: '[&_input]:px-4!', fit: true } );
                    tabs.add( c, p.root );
                } );
                new LX.Popover( popoverButton.root, [ incomeArea ], { align: 'end' } );
            }, { icon: 'Eye', iconPosition: 'start' } );
            subUtilsPanel.endLine( 'ml-auto' );

            this.lastShownLALData = tableWidget.data.body;
        }

        // ALB
        {
            const ALBContainer = LX.makeContainer( [ null, 'auto' ], Constants.TAB_CONTAINER_CLASSNAME.replace( 'rounded-lg', '' ) );
            this.fiscalTabs.add( 'ALB', ALBContainer, { selected: ( selectedTab === 'ALB' ) } );

            this.ALB_COLS = [
                [ 'País' ],
                [ 'Serie', null, () => '1' ], // 'A',
                [ 'Número', null, () => -1 ], // 'B',
                [ '' ], // 'C',
                [ 'Fecha', null, () => this.currentDate ], // 'D',
                [ 'Estado', null, () => 0 ], // 'E',
                [ 'Alm', null, () => 'LLA' ], // 'F',
                [ 'CD.Agente', 'Agente' ], // 'G',
                [ '' ], // 'H',
                [ 'CD.Cliente', 'Cliente' ], // 'I',
                [ 'Cliente' ], // 'J',
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ], // 'K', 'L', 'M', 'N', 'O',
                [ 'IVA', null, () => 0 ], // 'P',
                [ 'Recargo', null, () => 0 ], // 'Q',
                [ '' ], // 'R',
                [ 'Neto', null, ( str, row ) => {
                    const net = row['Total'];
                    const country = row['País'];
                    const iva = this.core.countryIVA[country];
                    return LX.round( net / iva );
                } ], // 'S',
                // 'T' -> 'AS'
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ 'Base', null, ( str, row ) => {
                    const net = row['Total'];
                    const country = row['País'];
                    const iva = this.core.countryIVA[country];
                    return LX.round( net / iva );
                } ], // 'AT'
                [ '' ],
                [ '' ], // 'AU', 'AV'
                [ 'IVA', null, ( str, row ) => {
                    const country = row['País'];
                    return LX.round( ( this.core.countryIVA[country] - 1 ) * 100 );
                } ], // 'AW'
                [ '' ],
                [ '' ], // 'AX', 'AY'
                [ 'Cuota', null, ( str, row ) => {
                    const country = row['País'];
                    const iva = this.core.countryIVA[country];
                    const net = row['Total'] / iva;
                    return LX.round( net * ( iva - 1 ) );
                } ], // 'AZ'
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ], // 'BA', 'BB', 'BC', 'BD', 'BE','BF', 'BG','BH', 'BI', 'BJ'
                [ 'Total' ], // 'BK'
                [ 'Pago', null, () => 'TR' ], // 'BL'
                [ 'Portes', null, () => 0 ], // 'BM'
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ],
                [ '' ], // 'BN', 'BO', 'BQ', 'BR', 'BS', 'BT', 'BU', 'BV', 'BW'
                [ 'Cobrado', null, () => 0 ], // 'BX'
                [ 'Traspaso', null, () => 0 ], // 'BY'
                [ 'Impreso', null, () => 'N' ], // 'BZ'
                [ 'Transporte', null, () => 9 ] // 'CA'
                // 'CB' -> 'DH'
                // [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ],
                // [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ], [ '' ],
            ];

            let modifiedData = this.countries.map( ( c ) => {
                return { 'Total': totalIncome[c], 'País': c, 'Cliente': `Ventas ${LX.toTitleCase( this.title )} ${c} Semana ${weekN}`,
                    'CD.Cliente': this.core.getClientCode( this.title, c, currentYear ), 'CD.Agente': this.core.getAgentCode( this.title, currentYear ) };
            } );

            // Process with COL info
            const tableData = modifiedData.map( ( row ) => {
                const lRow = [];
                for ( let c of this.ALB_COLS )
                {
                    const ogColName = c[0];
                    if ( ogColName === '' ) continue;
                    const fn = c[2] ?? ( ( str ) => str );
                    lRow.push( fn( row[ogColName] ?? '?', row ) );
                }
                return lRow;
            } );

            const tableWidget = new LX.Table( null, {
                head: this.ALB_COLS.map( ( c ) => {
                    return c[1] ?? c[0];
                } ).filter( ( v ) => v !== '' ),
                body: tableData
            }, {
                selectable: false,
                sortable: false,
                toggleColumns: true,
                centered: [ 'Serie', 'Posición', 'Número', 'Cantidad', 'Precio', 'Base', 'T', 'I', 'Total', 'CantidadR' ],
                filter: 'Artículo',
                hiddenColumns: [ 'Serie', 'Número' ]
            } );

            ALBContainer.appendChild( tableWidget.root );

            this.lastShownALBData = tableWidget.data.body;
        }

        // i don't know what is this.. removing it by now
        tmpArea.root.children[1].remove();
    }

    getSEURLabelsData( ignoreErrors = false, currentData, columnData, ORDER_ATTR, addSKUInOrderNumber = true )
    {
        // Process the xlsx first to detect empty fields
        if ( !ignoreErrors )
        {
            const errorFields = [];
            currentData.forEach( ( row, index ) => {
                for ( let c of columnData )
                {
                    const ogColName = c[0];
                    if ( ogColName.includes( '+' ) )
                    {
                        const tks = ogColName.split( '+' );

                        if ( !row[tks[0]] )
                        {
                            errorFields.push( [ index, tks[0] ] );
                        }
                    }
                    else
                    {
                        const v = c[2] ? c[2]( row[ogColName], row, this ) : row[ogColName];
                        if ( v === undefined )
                        {
                            errorFields.push( [ index, ogColName ] );
                        }
                    }
                }
            } );

            if ( errorFields.length )
            {
                const dialog = new LX.Dialog( '❌ Solucionar errores', ( p ) => {
                    p.root.classList.add( 'p-2', 'flex', 'flex-col' );

                    const pTop = new LX.Panel();
                    p.attach( pTop );

                    let columns = columnData.map( c => c[0].split( '+' )[0] );

                    const fixedData = LX.deepCopy( currentData );

                    for ( const [ errIndex, errName ] of errorFields )
                    {
                        pTop.addLabel( `No existe ${errName} (${fixedData[errIndex][ORDER_ATTR]})` );
                        const possibleIndex = columns.indexOf( errName );
                        pTop.addSelect( errName, columns, columns[possibleIndex], ( v ) => {
                            fixedData[errIndex][errName] = fixedData[errIndex][v];
                        } );
                    }

                    const pBottom = new LX.Panel( { height: 'auto' } );
                    p.attach( pBottom );

                    pBottom.sameLine( 2 );
                    pBottom.addButton( null, 'Ignorar', () => {
                        dialog.close();
                        this.exportSEUR( true, undefined, columnData, ORDER_ATTR );
                    }, { width: '50%', buttonClass: 'destructive' } );
                    pBottom.addButton( null, 'Exportar', () => {
                        dialog.close();
                        this.exportSEUR( false, fixedData, columnData, ORDER_ATTR );
                    }, { width: '50%', buttonClass: 'primary' } );
                }, { position: [ 'calc(50% - 300px)', '250px' ], size: [ '600px', 'min(600px, 80%)' ] } );

                return;
            }
        }

        let err = 0;
        let errMsg = '';
        let data = columnData.map( ( c ) => c[1] ?? c[0] );

        let errorFn = () => {
            LX.toast( 'Error de exportación', `❌ No se han podido generar las etiquetas: ${errMsg}`, {
                timeout: -1,
                position: 'top-center'
            } );
        };

        if ( !currentData?.length )
        {
            errMsg = `No existen datos.`;
            errorFn();
            return;
        }

        const orderNumbers = new Map();

        let rows = currentData.map( ( row, index ) => {
            const lRow = [];
            for ( let c of columnData )
            {
                const ogColName = c[0];

                if ( ogColName === ORDER_ATTR )
                {
                    const orderNumber = row[ogColName];

                    if ( orderNumbers.has( orderNumber ) )
                    {
                        const val = orderNumbers.get( orderNumber );
                        orderNumbers.set( orderNumber, [ ...val, index ] );
                    }
                    else
                    {
                        orderNumbers.set( orderNumber, [ index ] );
                    }
                }

                if ( ogColName.includes( '+' ) )
                {
                    const tks = ogColName.split( '+' );

                    if ( !ignoreErrors && !row[tks[0]] )
                    {
                        err = 1;
                        errMsg = `No existen direcciones válidas (${row[ORDER_ATTR]}).`;
                        return;
                    }

                    lRow.push( `${row[tks[0]] ?? ''}${row[tks[1]] ? ` ${row[tks[1]]}` : ''}` );
                }
                else
                {
                    const v = c[2] ? c[2]( row[ogColName], row, this ) : row[ogColName];

                    if ( !ignoreErrors && v === undefined )
                    {
                        err = 1;
                        errMsg = `No existen datos de ${ogColName} (${row[ORDER_ATTR]}).`;
                        return;
                    }

                    lRow.push( v );
                }
            }
            return lRow;
        } ).filter( ( v ) => v !== undefined );

        if ( err === 1 )
        {
            errorFn();
            return;
        }

        const multipleItemsOrderNames = Array.from( orderNumbers.values() ).filter( ( v ) => v.length > 1 );
        const skuIdx = data.indexOf( BaseApp.SKU_ATTR );

        for ( const repeats of multipleItemsOrderNames )
        {
            const finalIndex = repeats[0];
            const finalRow = rows[finalIndex];
            const finalQuantity = finalRow.at( -1 );
            const rest = repeats.slice( 1 );
            const trail = rest.reduce( ( p, c ) => {
                const q = rows[c].at( -1 ); // Get quantity
                return p + ` + ${rows[c][skuIdx]}${q > 1 ? ` x ${q}` : ''}`;
            }, finalQuantity > 1 ? ` x ${finalQuantity}` : '' );
            rest.forEach( ( r ) => {
                rows[r] = undefined;
            } );
            finalRow[skuIdx] += trail;
            finalRow[1] = 1; // Set always "1 BULTO" for multiple item orders
            finalRow[finalRow.length - 1] = 1; // Set always 1 UNIT for multiple item orders
        }

        // Remove tmp quantity from col data
        data = data.slice( 0, -1 );

        rows = rows
            .filter( r => r !== undefined )
            .map( r => {
                const q = r.at( -1 );
                if ( q > 1 )
                {
                    r[skuIdx] += ` x ${q}`;
                }
                return r.slice( 0, -1 );
            } );

        // Modify 1st col to add sku info to the order number
        if( addSKUInOrderNumber )
        {
            rows = rows.map( r => {
                const orderNumber = r[0];
                // replace all '+' to '-' and delete spaces
                const sku = r[skuIdx].replaceAll( '+', '-' ).replaceAll( ' ', '' );
                r[0] = `${sku}-${orderNumber}`;
                return r;
            } );
        }

        return [ data, ...rows ];
    }

    exportIVA()
    {
        const weekN = Utils.getWeekNumber( Utils.convertDateDMYtoMDY( this.currentDate ) );
        const appName = Utils.removeWhiteSpaces( this.title );
        const filename = `IVA_${appName}_SEMANA_${weekN}.xlsx`;
        const sheets = this.countries.map( ( c ) => {
            const filteredRows = LX.deepCopy( this.lastShownIVAData )
                .filter( ( row ) => ( row[0] === c ) )
                .map( ( row ) => row.slice( 1 ) );
            const data = [ LX.deepCopy( this.lastIVAColumnData ).slice( 1 ), ...filteredRows ];
            return this.core.createXLSXSheet( data );
        } );

        const workbook = this.core.createXLSXWorkbook( sheets, this.countries );
        this.core.exportXLSXWorkbook( workbook, filename );
    }

    getLALData( country, albNumberOffset )
    {
        const LALColumnData = this.LAL_COLS.map( ( c ) => {
            return c[1] ?? c[0];
        } ).slice( 1 );

        const filename = `LAL.xlsx`;
        const filteredRows = LX.deepCopy( this.lastShownLALData )
            .filter( ( row ) => ( row[0] === country ) )
            .map( ( row, index ) => {
                const m = row.slice( 1 );
                m[1] = this.albNumber + ( albNumberOffset ?? 0 ); // Add NUMBER offset based on new ALBARAN
                m[2] = index + 1; // Update _POSICIÓN_ based on new filtered data
                return m;
            } );
        const finalRowsWithEmptyColumns = [];
        filteredRows.forEach( ( row, index ) => {
            let lastFilledIndex = 0;
            const newRow = LALColumnData.map( ( d ) => {
                if ( d === '' ) return '';
                else return row[lastFilledIndex++];
            } );
            finalRowsWithEmptyColumns.push( newRow );
        } );
        const data = [ LALColumnData, ...finalRowsWithEmptyColumns ];
        return { filename, data };
    }

    getALBData( country, albNumberOffset )
    {
        const ALBColumnData = this.ALB_COLS.map( ( c ) => {
            return c[1] ?? c[0];
        } ).slice( 1 );

        const filename = `ALB.xlsx`;
        const filteredRows = LX.deepCopy( this.lastShownALBData )
            .filter( ( row ) => ( row[0] === country ) )
            .map( ( row, index ) => {
                const m = row.slice( 1 );
                m[1] = this.albNumber + ( albNumberOffset ?? 0 ); // Add NUMBER offset based on new ALBARAN
                return m;
            } );
        const finalRowsWithEmptyColumns = [];
        filteredRows.forEach( ( row, index ) => {
            let lastFilledIndex = 0;
            const newRow = ALBColumnData.map( ( d ) => {
                if ( d === '' ) return '';
                else return row[lastFilledIndex++];
            } );
            finalRowsWithEmptyColumns.push( newRow );
        } );
        const data = [ ALBColumnData, ...finalRowsWithEmptyColumns ];
        return { filename, data };
    }

    exportLAL( country )
    {
        if ( Number.isNaN( this.albNumber ) || this.albNumber < 0 )
        {
            LX.toast( 'Error', '❌ Número de albarán inválido.', { timeout: -1, position: 'top-center' } );
            return;
        }

        const offset = this.countries.indexOf( country );
        const { filename, data } = this.getLALData( country, offset );
        this.core.exportXLSXData( data, filename );
    }

    exportALB( country )
    {
        if ( Number.isNaN( this.albNumber ) || this.albNumber < 0 )
        {
            LX.toast( 'Error', '❌ Número de albarán inválido.', { timeout: -1, position: 'top-center' } );
            return;
        }

        const offset = this.countries.indexOf( country );
        const { filename, data } = this.getALBData( country, offset );
        this.core.exportXLSXData( data, filename );
    }

    async exportAlbaranes()
    {
        if ( Number.isNaN( this.albNumber ) || this.albNumber < 0 )
        {
            LX.toast( 'Error', '❌ Número de albarán inválido.', { timeout: -1, position: 'top-center' } );
            return;
        }

        const folders = {};

        this.countries.forEach( ( c, i ) => {

            // If there's no LAL data for the country, skip it
            // It has filename and data (array)
            // If data has only the header row, skip it
            const LALData = this.getLALData( c, i );
            if( !LALData || !LALData.data || LALData.data.length <= 1 ) return;
            console.log(LALData)

            const ALBData = this.getALBData( c, i );

            folders[c] = [ LALData, ALBData ];
        } );

        const zip = await this.core.zipWorkbooks( folders );
        LX.downloadFile( 'ALBARANES.zip', zip );
    }
}