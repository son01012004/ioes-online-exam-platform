/**
 * Minimal PDF 1.4 writer for plain-text reports.
 *
 * Uses the built-in Helvetica font (WinAnsi encoding). Vietnamese diacritics
 * are folded to ASCII so the file opens correctly in every PDF reader without
 * embedding an external font.
 */
const VIETNAMESE_FOLD: Record<string, string> = {
	'\u0103': 'a', '\u00E2': 'a', '\u0111': 'd', '\u00EA': 'e',
	'\u00F4': 'o', '\u01A1': 'o', '\u01B0': 'u',
	'\u0102': 'A', '\u00C2': 'A', '\u0110': 'D', '\u00CA': 'E',
	'\u00D4': 'O', '\u01A0': 'O', '\u01AF': 'U',
}

function normalizeText(text: string): string {
	return text
		.split('')
		.map((char) => VIETNAMESE_FOLD[char] || char.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))
		.map((char) => (char.charCodeAt(0) < 128 ? char : '?'))
		.join('')
}

function escapePdfText(text: string): string {
	return normalizeText(text).replace(/([\\()])/g, '\\$1')
}

/** Build a valid single-page PDF containing the supplied text lines. */
export function buildTextPdf(lines: string[]): Uint8Array<ArrayBuffer> {
	const encoder = new TextEncoder()
	const pageSize = '[0 0 595 842]'
	const linesPerPage = 58
	const pages: string[][] = []
	for (let i = 0; i < lines.length; i += linesPerPage) {
		pages.push(lines.slice(i, i + linesPerPage))
	}

	const objects: string[] = []
	const addObject = (body: string) => {
		objects.push(body)
		return objects.length
	}

	const fontId = addObject('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>')
	const contentIds: number[] = []
	const pageIds: number[] = []
	const pagesId = objects.length + pages.length + 1

	for (const pageLines of pages) {
		const content = ['BT', '/F1 10 Tf', '14 TL', '40 800 Td'].concat(
			pageLines.map((line) => `(${escapePdfText(line)}) Tj T*`),
			'ET',
		).join('\n')
		const contentBytes = encoder.encode(content)
		let stream = ''
		for (let i = 0; i < contentBytes.length; i++) stream += String.fromCharCode(contentBytes[i])
		contentIds.push(addObject(`<< /Length ${contentBytes.length} >>\nstream\n${stream}\nendstream`))
		pageIds.push(addObject(
			`<< /Type /Page /Parent ${pagesId} 0 R /MediaBox ${pageSize} /Resources << /Font << /F1 ${fontId} 0 R >> >> /Contents ${contentIds[contentIds.length - 1]} 0 R >>`,
		))
	}

	addObject(`<< /Type /Pages /Count ${pageIds.length} /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] >>`)
	const catalogId = addObject(`<< /Type /Catalog /Pages ${pagesId} 0 R >>`)

	let pdf = '%PDF-1.4\n'
	const offsets: number[] = [0]
	objects.forEach((body, index) => {
		offsets.push(encoder.encode(pdf).length)
		pdf += `${index + 1} 0 obj\n${body}\nendobj\n`
	})
	const xrefOffset = encoder.encode(pdf).length
	pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`
	for (const offset of offsets.slice(1)) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`
	pdf += `trailer\n<< /Size ${objects.length + 1} /Root ${catalogId} 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`

	return encoder.encode(pdf)
}
