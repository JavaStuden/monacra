package com.monarca.service;

import java.awt.image.BufferedImage;

/**
 * Turns a photo into a unit-length vector: photos of the same kind of garment
 * (cut, shape, fabric, colour) land close together, whatever the background.
 */
public interface PhotoEmbedder {
    /** False until the model has been loaded, or when the model is turned off. */
    boolean ready();

    /** Identifies the model, so vectors from another model are never mixed in. */
    String modelId();

    /** Returns an L2-normalised vector, or throws if the model is not ready. */
    float[] embed(BufferedImage image);

    PhotoEmbedder DISABLED = new PhotoEmbedder() {
        @Override public boolean ready() { return false; }
        @Override public String modelId() { return "disabled"; }
        @Override public float[] embed(BufferedImage image) {
            throw new IllegalStateException("Photo embedding model is disabled");
        }
    };
}
