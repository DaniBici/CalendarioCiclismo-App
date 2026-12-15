#!/usr/bin/env swift
// Genera el logotipo en placa de las dos apps: la placa de 62 × 32 con el
// calendario y la bicicleta calados, la misma geometría que `logoSvg` de
// js/header-html.js. El trazo se convierte en contorno y se resta de la placa
// en un único path, porque ni el catálogo de Xcode ni los vectores de Android
// admiten máscaras SVG.
//
// Uso, desde la raíz del repositorio: swift ios-app/IconComposer/plate-mark.swift
import CoreGraphics
import Foundation

func strokes() -> CGPath {
    let icons = CGMutablePath()
    func line(_ dx: CGFloat, _ points: [(CGFloat, CGFloat)]) {
        icons.addLines(between: points.map { CGPoint(x: $0.0 + dx, y: $0.1 + 4) })
    }
    func circle(_ dx: CGFloat, _ x: CGFloat, _ y: CGFloat, _ r: CGFloat) {
        icons.addEllipse(in: CGRect(x: x + dx - r, y: y + 4 - r, width: 2 * r, height: 2 * r))
    }
    // Calendario, desplazado 4; bicicleta, desplazada 34.
    icons.addRoundedRect(in: CGRect(x: 7, y: 8, width: 18, height: 18), cornerWidth: 2, cornerHeight: 2)
    line(4, [(16, 2), (16, 6)])
    line(4, [(8, 2), (8, 6)])
    line(4, [(3, 10), (21, 10)])
    circle(34, 18.5, 17.5, 3.5)
    circle(34, 5.5, 17.5, 3.5)
    circle(34, 15, 5, 1)
    line(34, [(12, 17.5), (12, 14), (9, 11), (13, 8), (15, 11), (17, 11)])
    return icons.copy(strokingWithWidth: 2, lineCap: .round, lineJoin: .round, miterLimit: 4)
}

/// Placa calada, escalada y centrada en `center`.
func plate(scale: CGFloat, center: CGPoint) -> String {
    let base = CGPath(roundedRect: CGRect(x: 0, y: 0, width: 62, height: 32), cornerWidth: 8, cornerHeight: 8, transform: nil)
    var transform = CGAffineTransform(translationX: center.x - 31 * scale, y: center.y - 16 * scale).scaledBy(x: scale, y: scale)
    // El trazador pierde precisión en un lienzo de 62 unidades.
    var up = CGAffineTransform(scaleX: 100, y: 100), down = CGAffineTransform(scaleX: 0.01, y: 0.01)
    let cut = base.copy(using: &up)!.subtracting(strokes().copy(using: &up)!, using: .winding)
    let path = cut.copy(using: &down)!.copy(using: &transform)!
    var d = ""
    func f(_ p: CGPoint) -> String {
        [p.x, p.y].map { v in
            var s = String(format: "%.3f", v)
            while s.hasSuffix("0") { s.removeLast() }
            if s.hasSuffix(".") { s.removeLast() }
            return s == "-0" ? "0" : s
        }.joined(separator: ",")
    }
    path.applyWithBlock { e in
        let p = e.pointee.points
        switch e.pointee.type {
        case .moveToPoint: d += "M" + f(p[0])
        case .addLineToPoint: d += "L" + f(p[0])
        case .addQuadCurveToPoint: d += "Q" + f(p[0]) + " " + f(p[1])
        case .addCurveToPoint: d += "C" + f(p[0]) + " " + f(p[1]) + " " + f(p[2])
        case .closeSubpath: d += "Z"
        @unknown default: break
        }
    }
    return d
}

func write(_ path: String, _ text: String) { try! text.write(toFile: path, atomically: true, encoding: .utf8) }

func svg(_ size: String, _ color: String, _ d: String) -> String {
    "<svg xmlns=\"http://www.w3.org/2000/svg\" viewBox=\"0 0 \(size)\"><path fill=\"\(color)\" fill-rule=\"evenodd\" d=\"\(d)\"/></svg>\n"
}

func vector(_ comment: String, dp: (Int, Int), viewport: (Int, Int), color: String, _ d: String) -> String {
    """
    <?xml version="1.0" encoding="utf-8"?>
    <!-- \(comment) Generado por ios-app/IconComposer/plate-mark.swift. -->
    <vector xmlns:android="http://schemas.android.com/apk/res/android"
        android:width="\(dp.0)dp"
        android:height="\(dp.1)dp"
        android:viewportWidth="\(viewport.0)"
        android:viewportHeight="\(viewport.1)">

        <path
            android:fillColor="\(color)"
            android:fillType="evenOdd"
            android:pathData="\(d)" />
    </vector>

    """
}

let assets = "ios-app/CalendarioCiclismo/Assets.xcassets"
let drawable = "android-app/app/src/main/res/drawable"

// Cabecera.
let header = plate(scale: 1, center: CGPoint(x: 31, y: 16))
write("\(assets)/HeaderPlate.imageset/plate.svg", svg("62 32", "#1a73e8", header))
write("\(drawable)/ic_cc_header_plate.xml",
      vector("Logotipo en placa de la cabecera; se tiñe con el acento.", dp: (62, 32), viewport: (62, 32), color: "#1A73E8", header))

// Arranque de iOS: lienzo de 100 × 168 con la placa centrada en sus 100 pt superiores.
let launch = plate(scale: 1.25, center: CGPoint(x: 50, y: 50))
write("\(assets)/LaunchLogo.imageset/logo.svg", svg("100 168", "#1a73e8", launch))
write("\(assets)/LaunchLogo.imageset/logo-dark.svg", svg("100 168", "#b7f34a", launch))

// Arranque de Android: el sistema dibuja el lienzo a 240 o 288 dp según la
// versión; a escala 0,43 la placa mide unos 77 dp de ancho en 288 dp, como la
// de iOS (77,5 pt), y cabe en el círculo visible del sistema. `SplashOverlay`
// deduce de esta escala dónde empieza el texto.
write("\(drawable)/ic_splash_logo.xml",
      vector("Logotipo en placa del arranque (sistema y SplashOverlay): azul en claro y lima en oscuro.",
             dp: (108, 108), viewport: (100, 100), color: "@color/splash_logo",
             plate(scale: 0.43, center: CGPoint(x: 50, y: 50))))
