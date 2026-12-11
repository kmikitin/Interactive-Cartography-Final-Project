// Heatmap creation and config
const heatmap = L.map('heatmap-map', {
    center: [41.84,-87.73],
    zoom: 10,
});
const heatmapCanvas = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxZoom: 16,
    minZoom: 10
}).addTo(heatmap);

function getPoints(severity = null) {
    return crashes.features
    .filter(feature =>
        severity === null || feature.properties.INJURY_CLASSIFICATION === severity
    )
    .map(feature => {
        const [longitude, latitude] = feature.geometry.coordinates;
        return [latitude, longitude];
    });
}

let heatGradient = {
    0.2: '#ffffb2',
    0.4: '#fecc5c',
    0.6: '#fd8d3c',
    0.8: '#f03b20',
    1: '#bd0026'
};
const heatOptions = {
    radius: 10,
    blur: 8,
    max: 25,
    maxZoom: 12,
    gradient: heatGradient
};
const allHeat = L.heatLayer(getPoints(null), heatOptions).addTo(heatmap);
const fatalHeat = L.heatLayer(getPoints('FATAL'), heatOptions);
const incapacitatedHeat = L.heatLayer(
    getPoints('INCAPACITATING INJURY'),
    heatOptions
);
const nonIncapacitatedHeat = L.heatLayer(
    getPoints('NONINCAPACITATING INJURY'),
    heatOptions
);
const yearLayers = [
    [allHeat, null],
    [fatalHeat, 'FATAL'],
    [incapacitatedHeat, 'INCAPACITATING INJURY'],
    [nonIncapacitatedHeat, 'NONINCAPACITATING INJURY']
];

let selectedSeverity = null;

function showHeatLayer(selectedLayer) {
    yearLayers.forEach(([layer]) => {
        if (layer !== selectedLayer) {
            heatmap.removeLayer(layer);
        }
    });
    if (!heatmap.hasLayer(selectedLayer)) {
        selectedLayer.addTo(heatmap);
    }
}

const crashPointColors = {
    'FATAL': '#bd0026',
    'INCAPACITATING INJURY': '#fd8d3c',
    'NONINCAPACITATING INJURY': '#fecc5c',
    'REPORTED, NOT EVIDENT': '#80b1d3',
    'NO INDICATION OF INJURY': '#a6dba0'
};

const crashPoints = L.layerGroup();

function updateCrashPoints(severity = null) {
    crashPoints.clearLayers();

    crashes.features
        .filter(feature =>
            severity === null || feature.properties.INJURY_CLASSIFICATION === severity
        )
        .forEach(feature => {
            const [longitude, latitude] = feature.geometry.coordinates;
            const data = feature.properties;
            const addressParts = [
                data.STREET_NO,
                data.STREET_DIRECTION,
                data.STREET_NAME
            ].filter(Boolean);
            const address = addressParts.join(' ') || 'Location unavailable';
            const injury = data.INJURY_CLASSIFICATION || 'Unknown';

            L.circleMarker([latitude, longitude], {
                radius: 5,
                color: '#ffffff',
                weight: 1,
                fillColor: crashPointColors[injury] || '#3388ff',
                fillOpacity: 0.85
            }).bindPopup(`
                <strong>Severity: ${injury}</strong><br>
                Date: ${data.CRASH_DATE || 'Unavailable'}<br>
                Location: ${address}<br>
                Traffic control: ${data.TRAFFIC_CONTROL_DEVICE || 'Unavailable'}<br>
                Primary cause: ${data.PRIM_CONTRIBUTORY_CAUSE || 'Unavailable'}
            `).addTo(crashPoints);
        });
}

function updateCrashPointVisibility() {
    if (heatmap.getZoom() >= 15) {
        if (!heatmap.hasLayer(crashPoints)) {
            heatmap.addLayer(crashPoints);
        }
    } else {
        heatmap.removeLayer(crashPoints);
    }
}

updateCrashPoints();
heatmap.on('zoomend', updateCrashPointVisibility);

function createSeverityControl() {
    const severityControl = L.control({ position: 'topright' });

    severityControl.onAdd = function() {
        const container = L.DomUtil.create('div', 'severity-control');
        L.DomEvent.disableClickPropagation(container);

        const options = [
            ['All Data', null, allHeat],
            ['Fatalities', 'FATAL', fatalHeat],
            ['Incapacitating Injuries', 'INCAPACITATING INJURY', incapacitatedHeat],
            ['Non-Incapacitating Injuries', 'NONINCAPACITATING INJURY', nonIncapacitatedHeat]
        ];

        options.forEach(([name, severity, layer], index) => {
            const label = L.DomUtil.create('label', 'severity-option', container);
            const radio = L.DomUtil.create('input', '', label);
            radio.type = 'radio';
            radio.name = 'crash-severity';
            radio.value = severity || 'all';
            radio.checked = index === 0;
            radio.addEventListener('change', function() {
                selectedSeverity = severity;
                showHeatLayer(layer);
                updateCrashPoints(severity);
            });
            label.append(document.createTextNode(name));
        });

        return container;
    };

    severityControl.addTo(heatmap);
}

createSeverityControl();

const heatLegend = L.control({position: 'bottomleft'});
heatLegend.onAdd = function(heatmap) {
    var div = L.DomUtil.create('div', 'legend'),
    colors = ['#ffffb2', '#fecc5c', '#fd8d3c', '#f03b20', '#bd0026'],
    labels = ['Lowest', 'Low', 'Medium', 'High', 'Highest'];
    div.innerHTML = '<b>Cycling Crash <br> Density <br></b>';
    for (var i = 0; i < colors.length; i++) {
        div.innerHTML += '<i style="background:' + colors[i] + '"></i>' + labels[i] + '<br>';
    }
    return div;
};
heatLegend.addTo(heatmap);

// mechanism to turn layers on/off
const heatLayers = [allHeat, fatalHeat, incapacitatedHeat, nonIncapacitatedHeat];
heatmap.on('overlayadd', event => {
    if (!heatLayers.includes(event.layer)) return;
    // workaround for Leaflet batch processing 
    // (essentially turn off layers not selected and don't re-add)
    setTimeout(() => {
        heatLayers.forEach(layer => {
            if (layer !== event.layer) {
                heatmap.removeLayer(layer);
            }
        });
    }, 0);
});


// Route Map creation and config
const routemap = L.map('routemap-map', {
    center: [41.84,-87.73],
    zoom: 9,
})
const routemapCanvas = L.tileLayer('https://server.arcgisonline.com/ArcGIS/rest/services/Canvas/World_Dark_Gray_Base/MapServer/tile/{z}/{y}/{x}', {
    attribution: 'Tiles &copy; Esri &mdash; Esri, DeLorme, NAVTEQ',
    maxZoom: 16,
    minZoom: 9
}).addTo(routemap);

const existingStreetLayer = L.geoJSON(routes, {
    filter: feature => feature.properties.STATUS === 'Existing',
    style: {
        color: '#1ced23',
        weight: 3,
        opacity: 1,
    }
}).addTo(routemap);

const recommendedStreetLayer = L.geoJSON(routes, {
    filter: feature => feature.properties.STATUS === 'Recommended',
    style: {
        color: '#ffc107',
        weight: 4,
        opacity: 1,
        dashArray: '8,8'
    }
}).addTo(routemap);

const fundedStreetLayer = L.geoJSON(routes, {
    filter: feature => feature.properties.STATUS === 'Funded',
    style: {
        color: '#ff7f0e',
        weight: 4,
        opacity: 1,
        dashArray: '8,8'
    }
}).addTo(routemap);

const existingTrailLayer = L.geoJSON(trails, {
    filter: feature => feature.properties.Status === 'Existing',
    style: {
        color: '#3388ff',
        weight: 3,
        opacity: 1
    }
}).addTo(routemap);

const recommendedTrailLayer = L.geoJSON(trails, {
    filter: feature => feature.properties.Status === 'Recommended',
    style: {
        color: '#ffc107',
        weight: 4,
        opacity: 1,
        dashArray: '8,8'
    }
}).addTo(routemap);

const fundedTrailLayer = L.geoJSON(trails, {
    filter: feature => feature.properties.Status === 'Funded',
    style: {
        color: '#ff7f0e',
        weight: 4,
        opacity: 1,
        dashArray: '8,8'
    }
}).addTo(routemap);

L.control.layers(null, {
    'Existing Street Routes': existingStreetLayer,
    'Recommended Street Routes': recommendedStreetLayer,
    'Funded Street Routes': fundedStreetLayer,
    'Existing Trails': existingTrailLayer,
    'Recommended Trails': recommendedTrailLayer,
    'Funded Trails': fundedTrailLayer
}).addTo(routemap);

const routeLegend = L.control({position: 'bottomleft'});
routeLegend.onAdd = function() {
    const div = L.DomUtil.create('div', 'legend');
    const items = [
        ['#1ced23', 'Existing Street Routes', 'solid'],
        ['#3388ff', 'Existing Trails', 'solid'],
        ['#ffc107', 'Recommended (not existing)', 'dashed'],
        ['#ff7f0e', 'Funded (not existing)', 'dashed']
    ];

    div.innerHTML = '<b>Cycling Routes</b><br>';
    items.forEach(([color, label, lineStyle]) => {
        div.innerHTML += `<i class="route-line" style="border-top:3px ${lineStyle} ${color}"></i>${label}<br>`;
    });
    return div;
};
routeLegend.addTo(routemap);