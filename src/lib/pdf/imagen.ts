// Convierte la primera página de un PDF (una factura o un ticket en PDF) en imagen, para leerle el
// QR de ARCA y los datos igual que a una foto.
export async function pdfAImagen(archivo: File): Promise<File> {
  const pdfjs = await import("pdfjs-dist");
  if (!pdfjs.GlobalWorkerOptions.workerSrc) {
    const embebido = (globalThis as { __PDF_WORKER_SRC__?: string })
      .__PDF_WORKER_SRC__;
    pdfjs.GlobalWorkerOptions.workerSrc =
      embebido ??
      new URL(
        "pdfjs-dist/build/pdf.worker.min.mjs",
        import.meta.url,
      ).toString();
  }
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(await archivo.arrayBuffer()),
  }).promise;
  try {
    const pagina = await doc.getPage(1);
    const vista = pagina.getViewport({ scale: 2.5 });
    const lienzo = document.createElement("canvas");
    lienzo.width = Math.ceil(vista.width);
    lienzo.height = Math.ceil(vista.height);
    const ctx = lienzo.getContext("2d")!;
    ctx.fillStyle = "#fff";
    ctx.fillRect(0, 0, lienzo.width, lienzo.height);
    await pagina.render({
      canvasContext: ctx,
      viewport: vista,
      canvas: lienzo,
    } as never).promise;
    const blob = await new Promise<Blob>((ok, mal) =>
      lienzo.toBlob(
        (b) => (b ? ok(b) : mal(new Error("No se pudo convertir el PDF."))),
        "image/png",
      ),
    );
    return new File([blob], archivo.name.replace(/\.pdf$/i, ".png"), {
      type: "image/png",
    });
  } finally {
    await doc.destroy();
  }
}
