/** Submit a virtual layer ranking of scanned components; no edges, edits, or file moves. */
export interface ProposeArchitectureInput {
    /**
     * Short title for the comparison.
     * @minLength 1
     * @maxLength 80
     */
    readonly title: string;
    /**
     * Exact revision returned by read_architecture.
     * @pattern ^[0-9a-f]{64}$
     */
    readonly revision: string;
    /**
     * Layers ordered outermost to innermost.
     * @minItems 1
     * @maxItems 10
     */
    readonly layers: readonly {
        /**
         * Unique layer name.
         * @minLength 1
         * @maxLength 50
         */
        readonly name: string;
        /**
         * Exact scanned component IDs.
         * @minItems 1
         * @maxItems 24
         */
        readonly components: readonly string[];
    }[];
}
