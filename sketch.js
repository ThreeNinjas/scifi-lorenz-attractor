let sigma; // = 46; //10;
let rho; // = 93; //28;
let beta; // = 30.11; //8/3;
let attractor = [];

let coordinates = {x: 0.1, y: 0, z: 0}
attractor.push(coordinates);
let dt = 0.001;
let currentLoop = 0;
let maxLoops = 1000000;

let cameraDim = {angle: 0, radius: 400};

let stability = false;

const params = new URLSearchParams(window.location.search);
const local = params.get('local');
let serverURL =
    local == 1 ? "http://localhost:3000/" : "https://jasonjbru.net/api/";
serverURL += "weather/guys";
let data = null;
let position = false;

async function setup() {
    createCanvas(400, 400, WEBGL);

    const lcarsFont = await loadFont('/fonts/Antonio-Regular.ttf');
    textFont(lcarsFont);
    textStyle(NORMAL);
 
    position = await getLocation();
    if (position) {
        serverURL += `?lat=${position.lat}&lon=${position.lon}`;
    }

    await loadWeather();
}

function draw() {
    background(0);
    //this shit helps position the text
    perspective();
    camera(300, -200, 400, 0, 0, 0, 0, 1, 0);

    background(0);
    drawGrid();
    if (data === null) {
        return;
    } else {
        sigma = data.temp;
        rho = data.hum;
        beta = data.pres;
    }
    drawingContext.clear(drawingContext.DEPTH_BUFFER_BIT);
    //camera(300, -200, 400, 0, 0, 0, 0, 1, 0);
   
    if (!stability) {
        for (let i = 0; i < 20 && currentLoop < maxLoops; i++, currentLoop++) {
                coordinates = lorenzCoordinates(coordinates, dt);
                attractor.push(coordinates);
        }
    }
    
    if (detectStability(attractor.slice(-10))) {
        stability = true;
    }

    push();
        //camera(0, cameraDim.radius * sin(cameraDim.angle), cameraDim.radius * cos(cameraDim.angle), 0, 0, 0, 0, cos(cameraDim.angle), -sin(cameraDim.angle));
        rotateX(cameraDim.angle)
        cameraDim.angle += 0.01;

        let center = findAttractorCenter(attractor);
        scale(fitToScreen(attractor));
        translate(-center.x, -center.y, -center.z);

        noFill();
        beginShape();
            attractor.forEach(p => {
                stroke(attractorColor(p));
                vertex(p.x, p.y, p.z);
            })
        endShape();
    
    pop();

    if (stability) {
        push();
            resetMatrix();
            camera();
            ortho();
            drawingContext.disable(drawingContext.DEPTH_TEST);
            fill('#339cccff');
            noStroke();
            textAlign(LEFT, TOP);
            textSize(20);
            text('STABILITY ACHIEVED', -width / 2 + 10, -height / 2 + 10);
            drawingContext.enable(drawingContext.DEPTH_TEST);
        pop();
    }

    if (data) {
    push();
        resetMatrix();
        camera();
        ortho();
        drawingContext.disable(drawingContext.DEPTH_TEST);
        fill('#339cccff');
        noStroke();
        textAlign(LEFT, BOTTOM);
        textSize(20);
        text('TMP: ' + data.temp, -width / 2 + 10, height / 2 - 50);
        text('HUM: ' + data.hum, -width / 2 + 10, height / 2 - 30);
        text('PRS: ' + data.pres, -width / 2 + 10, height / 2 - 10);
        drawingContext.enable(drawingContext.DEPTH_TEST);
    pop();
}
}

function lorenzCoordinates({x, y, z}, dt) {
    return {
        x: x + (sigma * (y - x)) * dt,
        y: y + (x * (rho - z) - y) * dt,
        z: z + (x * y - beta * z) * dt
    }
}

function attractorColor({x, y, z}) {
    return '#'+mapColor(x, {min: 30, max: 40})+
        mapColor(y, {min: -30, max: 30})+ 
        mapColor(z, {min: 0, max: 55})+'ff';
}

function mapColor(coord, {min, max}) {
    return Math.round(map(coord, min, max, 0x00, 0xFF, true)).toString(16).padStart(2, '0');
}

function findAttractorCenter(attractor) {
    return {
        x: (Math.min(...attractor.map(p => p.x)) + Math.max(...attractor.map(p => p.x))) / 2,
        y: (Math.min(...attractor.map(p => p.y)) + Math.max(...attractor.map(p => p.y))) / 2,
        z: (Math.min(...attractor.map(p => p.z)) + Math.max(...attractor.map(p => p.z))) / 2,
    }
}

function findBoundingRadius(attractor) {
    let center = findAttractorCenter(attractor);

    return Math.max(...attractor.map(p => 
        dist(center.x, center.y, center.z, p.x, p.y, p.z)
    ));
}

function fitToScreen(attractor) {
    let boundingRadius = findBoundingRadius(attractor);
    let fieldOfView = PI/3;

    let scaleFactor = cameraDim.radius * sin(fieldOfView / 2) / boundingRadius

    return scaleFactor - (scaleFactor * 0.1);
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
    const spacing = 30;

    push();
        translate(0, 0, 0)
        stroke('#ffaa0055');
        //loor
       // line(0, 0, 0, width/2, 0, 0);
        for (let i = spacing; i < 400; i+= spacing) {
            line(0, 0, i, width/2, 0, i);
        }
        //line(0, 0, 0, 0, 0, width/2);
        for (let i = spacing; i < 400; i += spacing) {
            line(i, 0, 0, i, 0, width);
        }

        //line(0, -height/2, 0, 0, 0, 0);

        for (let i = 0; i < 400; i += spacing) {
            line(0, -i, 0, width, -i, 0);
            line(i, 0, 0, i, -height, 0);
        }

        for (let i = 0; i < 400; i += spacing) {
            line(0, -i, 0, 0, -i, width);
            line(0, 0, i, 0, -height, i);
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