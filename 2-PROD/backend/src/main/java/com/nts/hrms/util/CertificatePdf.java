package com.nts.hrms.util;

import java.awt.Color;
import java.awt.Font;
import java.awt.Graphics2D;
import java.awt.RenderingHints;
import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.time.LocalDate;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HexFormat;
import java.util.List;
import java.util.Locale;
import java.util.zip.DeflaterOutputStream;
import javax.imageio.ImageIO;

public final class CertificatePdf {
    private static final int WIDTH = 842, HEIGHT = 595, SCALE = 2;
    private static final Color NAVY = new Color(10, 30, 64);
    private static final Color GOLD = new Color(176, 119, 27);
    private static final Color MUTED = new Color(75, 91, 115);
    private static final DateTimeFormatter DATE = DateTimeFormatter.ofPattern("d MMMM uuuu", Locale.ENGLISH);

    private CertificatePdf() {}

    public static byte[] render(String number, String name, String title, String programme,
                                LocalDate start, LocalDate end, LocalDate issued, String verifyUrl) throws IOException {
        var image = new BufferedImage(WIDTH * SCALE, HEIGHT * SCALE, BufferedImage.TYPE_INT_RGB);
        Graphics2D g = image.createGraphics();
        try {
            g.scale(SCALE, SCALE);
            g.setRenderingHint(RenderingHints.KEY_ANTIALIASING, RenderingHints.VALUE_ANTIALIAS_ON);
            g.setRenderingHint(RenderingHints.KEY_TEXT_ANTIALIASING, RenderingHints.VALUE_TEXT_ANTIALIAS_ON);
            g.setColor(new Color(251, 250, 245));
            g.fillRect(0, 0, WIDTH, HEIGHT);
            g.setColor(NAVY);
            g.fillRect(0, 0, WIDTH, 8);
            g.drawRect(23, 22, WIDTH - 46, HEIGHT - 44);
            g.setColor(GOLD);
            g.drawRect(29, 28, WIDTH - 58, HEIGHT - 56);
            g.drawLine(326, 147, 516, 147);
            g.drawLine(100, 455, WIDTH - 100, 455);

            try (var logo = CertificatePdf.class.getResourceAsStream("/static/logo.png")) {
                if (logo != null) {
                    BufferedImage mark = ImageIO.read(logo);
                    if (mark != null) {
                        int w = Math.min(130, Math.round(40f * mark.getWidth() / mark.getHeight()));
                        g.drawImage(mark, (WIDTH - w) / 2, 42, w, 40, null);
                    }
                }
            }
            centre(g, "Narayanadri Technology Solutions", 111, 22, Font.BOLD, NAVY);
            centre(g, title, 198, 43, Font.BOLD, NAVY);
            centre(g, "This certifies that", 244, 16, Font.PLAIN, MUTED);
            centre(g, name, 300, 36, Font.BOLD, NAVY);
            centre(g, "successfully completed", 337, 16, Font.PLAIN, MUTED);
            centre(g, programme, 377, 24, Font.BOLD, NAVY);
            centre(g, DATE.format(start) + " to " + DATE.format(end), 414, 15, Font.PLAIN, MUTED);
            centre(g, number + "  ·  Issued " + DATE.format(issued), 482, 14, Font.BOLD, NAVY);
            centre(g, "Verify this certificate", 515, 13, Font.BOLD, NAVY);
            centre(g, verifyUrl, 536, 10, Font.PLAIN, MUTED);
        } finally {
            g.dispose();
        }

        var pixels = new ByteArrayOutputStream();
        try (var compressed = new DeflaterOutputStream(pixels)) {
            byte[] bytes = new byte[image.getWidth() * 3];
            int[] row = new int[image.getWidth()];
            for (int y = 0; y < image.getHeight(); y++) {
                image.getRGB(0, y, image.getWidth(), 1, row, 0, image.getWidth());
                for (int x = 0; x < row.length; x++) {
                    bytes[3 * x] = (byte) (row[x] >> 16);
                    bytes[3 * x + 1] = (byte) (row[x] >> 8);
                    bytes[3 * x + 2] = (byte) row[x];
                }
                compressed.write(bytes);
            }
        }
        return pdf(pixels.toByteArray(), verifyUrl);
    }

    private static void centre(Graphics2D g, String value, int baseline, int size, int style, Color colour) {
        String text = value.replaceAll("\\p{Cntrl}", " ");
        Font font = new Font(Font.SANS_SERIF, style, size);
        int width = g.getFontMetrics(font).stringWidth(text);
        if (width > WIDTH - 132) font = font.deriveFont((float) size * (WIDTH - 132) / width);
        g.setColor(colour);
        g.setFont(font);
        g.drawString(text, (WIDTH - g.getFontMetrics().stringWidth(text)) / 2f, baseline);
    }

    private static byte[] pdf(byte[] pixels, String verifyUrl) {
        var out = new ByteArrayOutputStream();
        List<Integer> offsets = new ArrayList<>();
        write(out, "%PDF-1.4\n%âãÏÓ\n");
        object(out, offsets, "<< /Type /Catalog /Pages 2 0 R >>", null);
        object(out, offsets, "<< /Type /Pages /Kids [3 0 R] /Count 1 >>", null);
        object(out, offsets, "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 " + WIDTH + " " + HEIGHT + "]"
                + " /Resources << /XObject << /Art 5 0 R >> >> /Contents 4 0 R /Annots [6 0 R] >>", null);
        byte[] draw = ("q " + WIDTH + " 0 0 " + HEIGHT + " 0 0 cm /Art Do Q").getBytes(StandardCharsets.US_ASCII);
        object(out, offsets, "<< /Length " + draw.length + " >>", draw);
        object(out, offsets, "<< /Type /XObject /Subtype /Image /Width " + WIDTH * SCALE + " /Height " + HEIGHT * SCALE
                + " /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /FlateDecode /Length " + pixels.length + " >>", pixels);
        String urlHex = HexFormat.of().formatHex(verifyUrl.getBytes(StandardCharsets.US_ASCII));
        object(out, offsets, "<< /Type /Annot /Subtype /Link /Rect [66 51 776 99] /Border [0 0 0]"
                + " /A << /S /URI /URI <" + urlHex + "> >> >>", null);
        int xref = out.size();
        write(out, "xref\n0 " + (offsets.size() + 1) + "\n0000000000 65535 f \n");
        offsets.forEach(offset -> write(out, String.format(Locale.ROOT, "%010d 00000 n \n", offset)));
        write(out, "trailer\n<< /Size " + (offsets.size() + 1) + " /Root 1 0 R >>\nstartxref\n" + xref + "\n%%EOF\n");
        return out.toByteArray();
    }

    private static void object(ByteArrayOutputStream out, List<Integer> offsets, String dictionary, byte[] stream) {
        offsets.add(out.size());
        write(out, offsets.size() + " 0 obj\n" + dictionary + "\n");
        if (stream != null) {
            write(out, "stream\n");
            out.writeBytes(stream);
            write(out, "\nendstream\n");
        }
        write(out, "endobj\n");
    }

    private static void write(ByteArrayOutputStream out, String text) {
        out.writeBytes(text.getBytes(StandardCharsets.ISO_8859_1));
    }
}
