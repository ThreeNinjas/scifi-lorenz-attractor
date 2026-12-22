//TODO store color in attractor object
//TODO use buildGeometry() and model() to cache object to reuse geometry across frames
//TODO clean up

let sigma; // = 46; //10;
let rho; // = 93; //28;
let beta; // = 30.11; //8/3;

let attractor = [];
let unfilteredAttractor = [];
let attractorGeometries = [];

let coordinates = {x: 0.1, y: 0, z: 0, color: '#ffaa0000'};
attractor.push(coordinates);
unfilteredAttractor.push(coordinates);

let attractorBounds = {
    x: {min: Infinity, max: -Infinity},
    y: {min: Infinity, max: -Infinity},
    z: {min: Infinity, max: -Infinity},
};

let dt = 0.001;
let currentLoop = 0;
let cameraDim = {angle: 0, radius: 400};
let stability = false;
let infinityDetected = false;

const params = new URLSearchParams(window.location.search);
const local = params.get('local');
let serverURL =
    local == 1 ? "http://localhost:3000/" : "https://jasonjbru.net/api/";
serverURL += "weather/currentWeather";
let data = null;
let geoLocation = false;
let pointCount = 0;
let font;
let countDownToRefresh = 1800;

const maxLoops = 1000000;
const newCoordinatesPerFrame = 10; //controls how fast the attractor grows
const stabilityThreshold = 10;
const absoluteLimit = 2000;
const distanceThreshold = 2;
const attractorArraySizeThreshold = 500;

async function setup() {
    createCanvas(400, 400, WEBGL);
    background(0);
    // perspective();
    // camera(300, -100, 400, 0, 0, 0, 0, 1, 0);
    // drawingContext.clear(drawingContext.DEPTH_BUFFER_BIT);
    drawGrid();

    font = await loadFont('fonts/Antonio-Regular.ttf');
    textFont(font);
    textStyle(NORMAL);


    //displayText('Loading...', -50, 1, CENTER)
 
    geoLocation = await getLocation();
    if (geoLocation) {
        serverURL += `?lat=${geoLocation.lat}&lon=${geoLocation.lon}`;
    }

    loadWeather();
}

let lastTick = 0;

function draw() {
    if (millis() - lastTick >= 1000) {
        countDownToRefresh--;
        lastTick = millis();
    }
    
    background(0);
    drawGrid();
    if (data === null || !font) {
        loadingScreen();
        return;
    } 

    if (data.message) {
        displayText('Weather is not currently available.', -125, 1, CENTER)
        displayText('Trying again in ' + countDownToRefresh + ' seconds.', -125, 26, CENTER);
        return;
    }

    //this shit helps position the text
    perspective();
    camera(300, -100, 400, 0, 0, 0, 0, 1, 0);

    background(0);
    drawGrid();

    if (data === null) {
        return;
    } else {
        sigma = data.temp;
        rho = data.hum;
        beta = data.pres;

        // sigma = data.clouds;
        // rho = data.windSpeed;
        // beta = data.vis;
    }
    
    drawingContext.clear(drawingContext.DEPTH_BUFFER_BIT);
   
    if (!stability || pointCount <= 100000) {
        constructAttractor();
        if (attractor.length >= attractorArraySizeThreshold) {
            constructGeometries();
        }
    }

    calculatePointCount();
    
    if (unfilteredAttractor.length >= stabilityThreshold && detectStability(unfilteredAttractor)) {
        stability = true;
    }

    push();
        handleRotation();
        handleScaling();

        if (attractorGeometries.length > 0) {
            renderAttractorGeometries();
        }
        if (attractor.length > 1) {
            renderAttractor();
            let pointCoord = attractor.at(-1); 
            push();
                stroke(pointCoord.color);
                strokeWeight(7);
                point(pointCoord.x, pointCoord.y, pointCoord.z);
            pop();
        }
    pop();

    if (stability) {
        displayText('STABILITY ACHIEVED', -width / 2 + 10, -height / 2 + 10, TOP);
    }

    if (infinityDetected) {
        let infText = 'INFINITY DETECTED';
        displayText(infText, width/2 - textWidth(text) + 80, -height/2 + 10, TOP);
    }

    if (data) {
        displayText('TMP: ' + data.temp, -width / 2 + 10, height / 2 - 70);
        displayText('HUM: ' + data.hum, -width / 2 + 10, height / 2 - 50);
        displayText('PRS: ' + data.pres, -width / 2 + 10, height / 2 - 30);
    }

    
        displayText('POINTS: ' + pointCount, -width / 2 + 10, height / 2 - 10);
}

let loadingText = 'Loading';

function loadingScreen() {
    displayText(loadingText, -50, 1, CENTER)
    
    if (frameCount % 10 === 0) {
        if ((loadingText.split('.').length -1) < 6) {
            loadingText += '.';
        } else {
            loadingText = 'Loading';
        }
    }
}

function calculatePointCount() {
    if (attractor.length > 1) {
        pointCount = attractor.length;

        if (attractorGeometries.length > 0) {
            pointCount += (attractorGeometries.length * attractorArraySizeThreshold);
        }

        return pointCount;
    }
}

function constructGeometries() {
    const geometry = new p5.Geometry();

    geometry.vertices = attractor.map(p => createVector(p.x, p.y, p.z));
    geometry.edges = attractor.slice(1).map((p, i) => [i, i + 1]);
    geometry.vertexStrokeColors = attractor.flatMap(p => color(p.color).array());

    attractorGeometries.push(geometry);
    attractor = attractor.slice(-1);
}

function handleRotation() {
    rotateY(cameraDim.angle);
    cameraDim.angle += 0.01;
}

function handleScaling() {
    let center = findAttractorCenter(attractor);
    scale(fitToScreen(attractor));
    translate(-center.x, -center.y, -center.z);
}

function displayText(content, x, y, verticalAlign = BOTTOM) {
    push();
    resetMatrix();
    camera();
    ortho();
    drawingContext.disable(drawingContext.DEPTH_TEST);
    fill('#339cccff');
    noStroke();
    textAlign(LEFT, verticalAlign);
    textSize(20);
    text(content, x, y);
    drawingContext.enable(drawingContext.DEPTH_TEST);
    pop();
}

function renderAttractor() {
    noFill();
    beginShape();
    attractor.forEach(p => {
        stroke(p.color);
        vertex(p.x, p.y, p.z);
    });
    endShape();
}

function renderAttractorGeometries() {
    attractorGeometries.forEach(ag => {
        model(ag);
    })
}

function containsInifinities(point) {
    infinityDetected = ![point.x, point.y, point.z].every(p => Number.isFinite(p) && Math.abs(p) <= absoluteLimit);
    return infinityDetected;
}

function constructAttractor() {
    for (let i = 0; i < newCoordinatesPerFrame && currentLoop < maxLoops; i++, currentLoop++) {
        coordinates = lorenzCoordinates(coordinates, dt);
        if (containsInifinities(coordinates)) {
            break;
        }
        updateBounds(coordinates);

        if (distanceThresholdMet(attractor.at(-1), coordinates)) {
            attractor.push(coordinates);
        }

        unfilteredAttractor.push(coordinates);
        if (unfilteredAttractor.length > stabilityThreshold) {
            unfilteredAttractor.shift();
        }
    }
}

function lorenzCoordinates({x, y, z}, dt) {
    let p = {
        x: x + (sigma * (y - x)) * dt,
        y: y + (x * (rho - z) - y) * dt,
        z: z + (x * y - beta * z) * dt,
        color: ''
    };

    p.color = attractorColor(p);

    return p;
}

function attractorColor({x, y, z}) { 
    if (containsInifinities({x, y, z})) {
        return;
    }

    if (!Number.isFinite(attractorBounds.x.min) || !Number.isFinite(attractorBounds.x.max) || attractorBounds.x.min === attractorBounds.x.max) {
        return color('#ffaa00');
    }

    let xColor = lerpColor(color('#9966ff'), color('#99cc33'), map(x, attractorBounds.x.min, attractorBounds.x.max, 0, 1, true));
    let yColor = lerpColor(color('#9966ff'), color('#41c4f7'), map(y, attractorBounds.y.min, attractorBounds.y.max, 0, 1, true));
    let zColor = lerpColor(color('#9966ff'), color('#ffaa00'), map(z, attractorBounds.z.min, attractorBounds.z.max, 0, 1, true));

    return lerpColor(lerpColor(xColor, yColor, 0.5), zColor, 1/3);
}

function mapColor(coord, {min, max}) {
    return Math.round(map(coord, min, max, 0x00, 0xFF, true)).toString(16).padStart(2, '0');
}

function findAttractorCenter(attractor) {
    return {
        x: (attractorBounds.x.min + attractorBounds.x.max) / 2,
        y: (attractorBounds.y.min + attractorBounds.y.max) / 2,
        z: (attractorBounds.z.min + attractorBounds.z.max) / 2,
    }
}

function findBoundingRadius(attractor) {
    let center = findAttractorCenter(attractorBounds);
    return dist(center.x, center.y, center.z, attractorBounds.x.max, attractorBounds.y.max, attractorBounds.z.max);
}

function fitToScreen(attractor) {
    let boundingRadius = findBoundingRadius(attractor);
    let fieldOfView = PI/3;

    let scaleFactor = cameraDim.radius * sin(fieldOfView / 2) / boundingRadius

    return scaleFactor - (scaleFactor * 0.3);
}

function detectStability(points) {
    let stable = 0;
    for (const axis of ['x', 'y', 'z']) {
        let thisAxis = points.map(p => Number(p[axis].toFixed(2)));

        if (new Set(thisAxis).size == 1) {
            stable++;
        }
    }

    return stable == 3 ? true : false;
}

function drawGrid() {
    perspective();
    camera(300, -100, 400, 0, 0, 0, 0, 1, 0);
    drawingContext.clear(drawingContext.DEPTH_BUFFER_BIT);
    const spacing = 30;

    push();
        translate(0, 0, 0);
        stroke('#ffaa0055');

        for (let i = spacing; i < 400; i += spacing) {
            line(0, 0, i, width, 0, i);
            line(i, 0, 0, i, 0, width);
        }

        for (let i = 0; i < 400; i += spacing) {
            line(0, -i, 0, 0, -i, width);
            line(0, 0, i, 0, -height + 100, i);
        }

        for (let i = 0; i < 400; i += spacing) {
            line(0, -i, 0, width, -i, 0);
            line(i, 0, 0, i, -height, 0);
        }
    pop();
}

async function getLocation() { 
    return new Promise(resolve => {
        if (!navigator.geolocation) { console.log('hello');
            resolve(false);
            return;
        }

        const watchId = navigator.geolocation.watchPosition(
            position => {
                navigator.geolocation.clearWatch(watchId);
                resolve({lat: position.coords.latitude, lon: position.coords.longitude});
            },
            error => {
                navigator.geolocation.clearWatch(watchId);
                    resolve(false);
            },
            {
                enableHighAccuracy: true,
                maximumAge: 0
            }
        );
    });
}

async function loadWeather() { 
    console.log(serverURL);
    data = await updateWeather();
    return data;
}

async function updateWeather() {
    let oldData = data;

    try {
        const nextData = await fetch(serverURL)
            .then(r => r.json());
        data = nextData && nextData.error ? oldData : nextData;
        console.log(data);
        return data;
    } catch (e) {
        data = oldData;
        if (!data) {
            data = {
                temp: 46,
                pres: 29.42,
                hum: 53
            };
        }
        return data;
    }
}

function updateBounds(coordinates) {
    for (const axis of ['x', 'y', 'z']) {
        attractorBounds[axis].min = Math.min(attractorBounds[axis].min, coordinates[axis]);
        attractorBounds[axis].max = Math.max(attractorBounds[axis].max, coordinates[axis]);
    }
}

function distanceThresholdMet(previous, next) {
    return dist(previous.x, previous.y, previous.z, next.x, next.y, next.z) >= distanceThreshold;
}