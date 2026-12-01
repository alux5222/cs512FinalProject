function createBenches() {

    const benches = [];

    const radius = 22;
    const count = 6;

    for (let i = 0; i < count; i++) {

        const angle =
            (i / count) * Math.PI * 2;

        benches.push({
            x: radius * Math.cos(angle),
            y: 0.05,
            z: radius * Math.sin(angle),

            rotation: -angle - Math.PI / 2
        });
    }

    return benches;
}

function drawBench(bench, parts, drawPart) {

    // Parent transformation for the entire bench
    const root = multiply(
        translate(bench.x, bench.y, bench.z),
        rotateY(bench.rotation)
    );

    // Draw an individual cube component
    function drawPiece(part, x, y, z, sx, sy, sz) {

        const model = multiply(
            root,
            multiply(
                translate(x, y, z),
                scale(sx, sy, sz)
            )
        );

        drawPart(part, model);
    }

    // ================= WOODEN SEAT =================

    // Four horizontal wooden planks
    for (let i = 0; i < 4; i++) {

        drawPiece(
            parts.wood,
            0, 1.0, -0.45 + i * 0.30,
            1.8, 0.07, 0.13
        );
    }

    // ================= BACKREST =================

    // Three horizontal wooden planks
    for (let i = 0; i < 3; i++) {

        drawPiece(
            parts.wood,
            0, 1.30 + i * 0.28, -0.52,
            1.8, 0.12, 0.07
        );
    }

    // ================= METAL FRAME =================

    for (const x of [-1.45, 1.45]) {

        // Front legs
        drawPiece(
            parts.metal,
            x, 0.47, 0.42,
            0.09, 0.47, 0.09
        );

        // Rear legs
        drawPiece(
            parts.metal,
            x, 0.47, -0.45,
            0.09, 0.47, 0.09
        );

        // Backrest supports
        drawPiece(
            parts.metal,
            x, 1.42, -0.63,
            0.08, 0.55, 0.08
        );

        // Support beneath the seat
        drawPiece(
            parts.metal,
            x, 0.88, 0,
            0.10, 0.08, 0.62
        );

        // Armrests
        drawPiece(
            parts.metal,
            x, 1.38, 0,
            0.08, 0.06, 0.55
        );

        // Front armrest supports
        drawPiece(
            parts.metal,
            x, 1.17, 0.42,
            0.07, 0.20, 0.07
        );
    }
}

function drawBenches(benches, parts, drawPart) {

    for (const bench of benches) {

        drawBench(bench, parts, drawPart);
    }
}